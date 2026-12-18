"""RTX 5090 PyTorch CUDA whole-planet v003 terrain, dune, JFA, thermal & mipmap engine.

Vectorized float32 GPU port integrating:
  - `seamless_s2_dunes.py` pure 3D S^2 wind + Namib asymmetric slip-face dunes (no cube-edge seam!)
  - `global_biome_detail.py` f3_02 / f4_00 / e08 tectonic + terraced mesa + Chott + yardang fixes
  - Vectorized GPU Jump-Flooding (`jfa_distance_cuda`)
  - Race-free 2-color checkerboard GPU thermal repose erosion (`thermal_checkerboard_cuda`)
  - 11-channel physical substrate `ground_masks` + `v003` categorical physics ID (0..6)
  - Exact GPU `L6..L0` mipmap coarsening (box mean continuous + lowest-tie-break 2x2 mode categorical)

Designed to run strictly inside a caller-enforced VRAM budget (< 256 MB in CPU_OPEN micro-bench;
up to 16x16 macro-blocks on 32 GB RTX 5090 when GPU_OPEN!).
"""
from __future__ import annotations

import math
import torch
import torch.nn.functional as F

R_M = 5232500.0
MASK_32 = 0xFFFFFFFF

# Cube-face (normal, u, v) basis matching cube.py / Astra cubeface.js
_FACES = [
    ([1.0, 0.0, 0.0], [0.0, 0.0, -1.0], [0.0, 1.0, 0.0]),
    ([-1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, 1.0, 0.0]),
    ([0.0, 1.0, 0.0], [1.0, 0.0, 0.0], [0.0, 0.0, -1.0]),
    ([0.0, -1.0, 0.0], [1.0, 0.0, 0.0], [0.0, 0.0, 1.0]),
    ([0.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]),
    ([0.0, 0.0, -1.0], [-1.0, 0.0, 0.0], [0.0, 1.0, 0.0]),
]


def cube_dirs_cuda(face: int, ti0: int, tj0: int, n_side: int, tile_cells: int, face_n: int, device: torch.device) -> torch.Tensor:
    """Compute (n_side, n_side, 3) float32 unit directions on sphere directly on GPU."""
    s0 = -1.0 + 2.0 * (ti0 * tile_cells) / face_n
    s1 = -1.0 + 2.0 * (ti0 * tile_cells + n_side) / face_n
    t0 = -1.0 + 2.0 * (tj0 * tile_cells) / face_n
    t1 = -1.0 + 2.0 * (tj0 * tile_cells + n_side) / face_n
    # Cell-centered EAC sampling so adjacent macro-blocks never duplicate border columns/rows
    ds = (s1 - s0) / n_side
    dt = (t1 - t0) / n_side
    s = s0 + (torch.arange(n_side, dtype=torch.float32, device=device) + 0.5) * ds
    t = t0 + (torch.arange(n_side, dtype=torch.float32, device=device) + 0.5) * dt
    tt, ss = torch.meshgrid(t, s, indexing="ij")
    a = torch.tan(ss * (math.pi * 0.25))[..., None]
    b = torch.tan(tt * (math.pi * 0.25))[..., None]
    nf, uf, vf = (torch.tensor(v, dtype=torch.float32, device=device) for v in _FACES[face])
    p = nf + a * uf + b * vf
    return F.normalize(p, dim=-1, eps=1e-12)


def _ss(e0: float, e1: float, x: torch.Tensor) -> torch.Tensor:
    t = torch.clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _hash3_grad(ix: torch.Tensor, iy: torch.Tensor, iz: torch.Tensor, fx: torch.Tensor, fy: torch.Tensor, fz: torch.Tensor, seed: int) -> torch.Tensor:
    """Exact int64-masked 3D gradient dot product (avoids signed right-shift artifacts!)."""
    # Use int32-safe Murmur-style mix via int64 masked to 32 bits
    h = (ix.to(torch.int64) * 374761393 + iy.to(torch.int64) * 668265263 + iz.to(torch.int64) * 2147483647 + seed * 1442695041) & MASK_32
    h = ((h ^ (h >> 13)) * 1274126177) & MASK_32
    h = h ^ (h >> 16)
    k = h & 15
    u = torch.where(k < 8, fx, fy)
    v = torch.where(k < 4, fy, torch.where((k == 12) | (k == 14), fx, fz))
    su = torch.where((k & 1) == 0, u, -u)
    sv = torch.where((k & 2) == 0, v, -v)
    return su + sv


def gnoise3_cuda(x: torch.Tensor, y: torch.Tensor, z: torch.Tensor, seed: int) -> torch.Tensor:
    """Vectorized 3D Perlin gradient noise on CUDA float32."""
    ix = torch.floor(x)
    iy = torch.floor(y)
    iz = torch.floor(z)
    fx = x - ix
    fy = y - iy
    fz = z - iz
    ix_i = ix.to(torch.int32)
    iy_i = iy.to(torch.int32)
    iz_i = iz.to(torch.int32)
    u = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
    v = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)
    w = fz * fz * fz * (fz * (fz * 6.0 - 15.0) + 10.0)

    c000 = _hash3_grad(ix_i, iy_i, iz_i, fx, fy, fz, seed)
    c100 = _hash3_grad(ix_i + 1, iy_i, iz_i, fx - 1.0, fy, fz, seed)
    c010 = _hash3_grad(ix_i, iy_i + 1, iz_i, fx, fy - 1.0, fz, seed)
    c110 = _hash3_grad(ix_i + 1, iy_i + 1, iz_i, fx - 1.0, fy - 1.0, fz, seed)
    c001 = _hash3_grad(ix_i, iy_i, iz_i + 1, fx, fy, fz - 1.0, seed)
    c101 = _hash3_grad(ix_i + 1, iy_i, iz_i + 1, fx - 1.0, fy, fz - 1.0, seed)
    c011 = _hash3_grad(ix_i, iy_i + 1, iz_i + 1, fx, fy - 1.0, fz - 1.0, seed)
    c111 = _hash3_grad(ix_i + 1, iy_i + 1, iz_i + 1, fx - 1.0, fy - 1.0, fz - 1.0, seed)

    x00 = c000 + (c100 - c000) * u
    x10 = c010 + (c110 - c010) * u
    x01 = c001 + (c101 - c001) * u
    x11 = c011 + (c111 - c011) * u
    y0 = x00 + (x10 - x00) * v
    y1 = x01 + (x11 - x01) * v
    return y0 + (y1 - y0) * w


def fbm3_cuda(d: torch.Tensor, freq: float, octaves: int, seed: int, gain: float = 0.5, lac: float = 2.03) -> torch.Tensor:
    nx, ny, nz = d[..., 0], d[..., 1], d[..., 2]
    f = float(freq)
    a = 1.0
    s = torch.zeros_like(nx)
    norm = 0.0
    for o in range(octaves):
        s = s + a * gnoise3_cuda(nx * f + 17.3 * o, ny * f - 9.1 * o, nz * f + 3.7 * o, seed + o * 19)
        norm += a
        a *= gain
        f *= lac
    return s / norm


def ridged3_cuda(d: torch.Tensor, freq: float, octaves: int, seed: int, gain: float = 0.5, lac: float = 2.07) -> torch.Tensor:
    nx, ny, nz = d[..., 0], d[..., 1], d[..., 2]
    f = float(freq)
    a = 1.0
    s = torch.zeros_like(nx)
    prev = torch.ones_like(nx)
    norm = 0.0
    for o in range(octaves):
        r = 1.0 - torch.abs(gnoise3_cuda(nx * f + 5.1 * o, ny * f + 11.9 * o, nz * f - 7.3 * o, seed + 31 + o * 23))
        r = r * r * prev
        prev = 0.4 + 0.6 * r
        s = s + a * r
        norm += a
        a *= gain
        f *= lac
    return s / norm


def _asym_dune_wave(phase: torch.Tensor, stoss_frac: float) -> torch.Tensor:
    u = phase - torch.floor(phase)
    stoss = (u / stoss_frac).clamp(0.0, 1.0).pow(0.78)
    lee = ((1.0 - u) / (1.0 - stoss_frac)).clamp(0.0, 1.0).pow(1.08)
    return torch.where(u < stoss_frac, stoss, lee)


def eval_s2_erg_dunes_cuda(d: torch.Tensor, cover: torch.Tensor, seed: int, R: float = R_M):
    """Pure 3D S^2 seamless Namib/Rub' al Khali asymmetric dune synthesizer on RTX 5090."""
    out_dtype = cover.dtype
    d_n = d.to(out_dtype)
    supply = _ss(0.08, 0.85, cover.clamp(0.0, 1.0))
    abs_lat = torch.abs(torch.asin(d_n[..., 1].clamp(-1.0, 1.0)))
    conv = torch.exp(-((abs_lat - 0.52) / 0.22) ** 2)
    var_w = (0.18 + 0.62 * conv + 0.22 * fbm3_cuda(d_n, 5.5, 2, seed + 577)).clamp(0.0, 1.0)

    warp_a = 1400.0 * fbm3_cuda(d_n, R / 62000.0, 2, seed + 601)
    warp_b = 1200.0 * fbm3_cuda(d_n, R / 54000.0, 2, seed + 619)
    warp_s = 420.0 * fbm3_cuda(d_n, R / 18000.0, 2, seed + 641)

    # Use float64 only for the 3D metric phase dot+floor so R = 5.23e6 m avoids 0.5 m float32 ULP stairstepping
    dx64, dy64, dz64 = d[..., 0].double(), d[..., 1].double(), d[..., 2].double()
    R64 = float(R)
    inv_draa = 1.0 / 5200.0
    inv_sec = 1.0 / 1600.0
    u_dr = ((dx64 * 0.883 + dy64 * 0.469) * R64 + warp_a.double()) * inv_draa
    v_dr = ((dz64 * 0.883 - dx64 * 0.469) * R64 + warp_b.double()) * inv_draa
    u_sc = ((dx64 * 0.883 + dy64 * 0.469) * R64 + warp_s.double()) * inv_sec
    v_sc = ((dz64 * 0.883 - dx64 * 0.469) * R64 + 0.35 * warp_s.double()) * inv_sec
    u_dr_f = (u_dr - torch.floor(u_dr)).to(out_dtype)
    v_dr_f = (v_dr - torch.floor(v_dr)).to(out_dtype)
    s_a0 = ((u_dr * 0.85) - torch.floor(u_dr * 0.85)).to(out_dtype)
    s_a1 = ((0.5 * u_dr + 0.866025 * v_dr) - torch.floor(0.5 * u_dr + 0.866025 * v_dr)).to(out_dtype)
    s_a2 = ((0.5 * u_dr - 0.866025 * v_dr) - torch.floor(0.5 * u_dr - 0.866025 * v_dr)).to(out_dtype)
    sec_ph_raw = u_sc * 0.92 + 0.22 * v_sc
    sec_phase_f = (sec_ph_raw - torch.floor(sec_ph_raw)).to(out_dtype)

    lin_prof = _asym_dune_wave(v_dr_f, 0.56)
    lin_sharp = ((lin_prof - 0.16).clamp(min=0.0) / 0.84).pow(1.45)
    draa_mod = 0.78 + 0.30 * fbm3_cuda(d_n, R / 48000.0, 2, seed + 673)

    tr_prof = _asym_dune_wave(u_dr_f, 0.78)
    tr_sharp = ((tr_prof - 0.12).clamp(min=0.0) / 0.88).pow(1.28)

    a0 = _asym_dune_wave(s_a0, 0.58)
    a1 = _asym_dune_wave(s_a1, 0.58)
    a2 = _asym_dune_wave(s_a2, 0.58)
    star_prof = ((a0 + a1 + a2) / 3.0).pow(1.85) * 1.55

    star_w = _ss(0.45, 0.78, var_w)
    lin_w = (1.0 - star_w) * (1.0 - _ss(0.35, 0.75, supply))
    tr_w = (1.0 - star_w) * _ss(0.35, 0.75, supply)

    draa_shape = (lin_w * lin_sharp + tr_w * tr_sharp + star_w * star_prof) * draa_mod
    draa_h = (115.0 + 95.0 * supply) * draa_shape

    sec_prof = _asym_dune_wave(sec_phase_f, 0.76)
    sec_u = sec_phase_f
    sec_slip = _ss(0.72, 0.78, sec_u) * (1.0 - _ss(0.96, 1.0, sec_u))
    sec_h = (14.0 + 28.0 * supply) * (0.25 + 0.75 * _ss(0.15, 0.65, draa_shape)) * sec_prof.pow(1.15)

    dh = (draa_h + sec_h) * supply
    inter = _ss(0.42, 0.06, draa_shape) * (0.5 + 0.5 * supply)
    tr_u = u_dr_f
    slip = (_ss(0.72, 0.79, tr_u) * (1.0 - _ss(0.96, 1.0, tr_u)) * tr_w + 0.75 * sec_slip).clamp(0.0, 1.0) * supply
    return dh, inter, slip


def jfa_distance_cuda(seed_mask: torch.Tensor, cell_m: float) -> torch.Tensor:
    """Textbook RTX 5090 Jump-Flooding Algorithm (exact nearest-seed distance in metres)."""
    H, W = seed_mask.shape
    device = seed_mask.device
    yy, xx = torch.meshgrid(
        torch.arange(H, dtype=torch.int32, device=device),
        torch.arange(W, dtype=torch.int32, device=device),
        indexing="ij",
    )
    sy = torch.where(seed_mask, yy, torch.full_like(yy, -1))
    sx = torch.where(seed_mask, xx, torch.full_like(xx, -1))
    best_d2 = torch.where(seed_mask, torch.zeros((H, W), dtype=torch.float32, device=device), torch.full((H, W), 1e18, dtype=torch.float32, device=device))

    step = 1
    while step * 2 < max(H, W):
        step *= 2
    while step >= 1:
        # 8-neighbor shifted reads directly on int32 (avoids float32 round-trip temps)
        sy_p = F.pad(sy, (step, step, step, step), mode="constant", value=-1)
        sx_p = F.pad(sx, (step, step, step, step), mode="constant", value=-1)
        for dy in (-step, 0, step):
            for dx in (-step, 0, step):
                if dy == 0 and dx == 0:
                    continue
                cy = sy_p[step + dy:step + dy + H, step + dx:step + dx + W]
                cx = sx_p[step + dy:step + dy + H, step + dx:step + dx + W]
                valid = cy >= 0
                d2 = torch.where(valid, (yy - cy).float().square() + (xx - cx).float().square(), torch.full_like(best_d2, 1e18))
                better = d2 < best_d2
                best_d2 = torch.where(better, d2, best_d2)
                sy = torch.where(better, cy, sy)
                sx = torch.where(better, cx, sx)
        step //= 2
    return torch.sqrt(best_d2.clamp(min=0.0)) * float(cell_m)


def thermal_checkerboard_cuda(h: torch.Tensor, hard_mask: torch.Tensor, cell_m: float, repose_deg: float = 34.0, iters: int = 8) -> torch.Tensor:
    """Race-free, mass-conserving, downslope-only 2-color checkerboard thermal repose erosion."""
    H, W = h.shape
    talus_dz = math.tan(math.radians(repose_deg)) * float(cell_m)
    out = h.clone()
    yy, xx = torch.meshgrid(torch.arange(H, device=h.device), torch.arange(W, device=h.device), indexing="ij")
    even_m = ((yy + xx) & 1) == 0
    soft = hard_mask < 0.5
    zero_row = torch.zeros((1, W), dtype=out.dtype, device=out.device)
    zero_col = torch.zeros((H, 1), dtype=out.dtype, device=out.device)
    for _ in range(iters):
        for color_m in (even_m, ~even_m):
            hp = F.pad(out[None, None], (1, 1, 1, 1), mode="replicate")[0, 0]
            # 4-axial excess drops exceeding angle of repose (zero-flux boundaries)
            d_n = (out - hp[0:H, 1:W + 1] - talus_dz).clamp(min=0.0)
            d_s = (out - hp[2:H + 2, 1:W + 1] - talus_dz).clamp(min=0.0)
            d_w = (out - hp[1:H + 1, 0:W] - talus_dz).clamp(min=0.0)
            d_e = (out - hp[1:H + 1, 2:W + 2] - talus_dz).clamp(min=0.0)
            d_n[0, :] = 0.0
            d_s[-1, :] = 0.0
            d_w[:, 0] = 0.0
            d_e[:, -1] = 0.0
            d_sum = d_n + d_s + d_w + d_e
            d_max = torch.maximum(torch.maximum(d_n, d_s), torch.maximum(d_w, d_e))
            active = color_m & soft & (d_sum > 0.0)
            # Transfer at most 45% of steepest excess so repose settles monotonically without overshoot
            move = torch.where(active, 0.45 * d_max, torch.zeros_like(out))
            inv_sum = torch.where(active, move / d_sum.clamp(min=1e-12), torch.zeros_like(out))
            f_n = d_n * inv_sum
            f_s = d_s * inv_sum
            f_w = d_w * inv_sum
            f_e = d_e * inv_sum
            # Gather downslope inflows from opposite-color neighbors
            in_from_n = torch.cat([zero_row, f_s[:-1, :]], dim=0)
            in_from_s = torch.cat([f_n[1:, :], zero_row], dim=0)
            in_from_w = torch.cat([zero_col, f_e[:, :-1]], dim=1)
            in_from_e = torch.cat([f_w[:, 1:], zero_col], dim=1)
            out = out - move + (in_from_n + in_from_s + in_from_w + in_from_e)
    return out


def coarsen_tile_cuda(h: torch.Tensor, ground: torch.Tensor, area_id: torch.Tensor, phys_id: torch.Tensor):
    """Exact v003 GPU mipmap coarsening: 2x2 box mean continuous, 2x2 lowest-tie-break mode categorical."""
    hc = F.avg_pool2d(h[None, None], kernel_size=2, stride=2)[0, 0]
    gc = F.avg_pool2d(ground.permute(2, 0, 1)[None], kernel_size=2, stride=2)[0].permute(1, 2, 0)

    def _mode2x2(ids: torch.Tensor, num_classes: int = 7) -> torch.Tensor:
        oh = F.one_hot(ids.long().clamp(0, num_classes - 1), num_classes=num_classes).float()  # (H,W,C)
        cnt = F.avg_pool2d(oh.permute(2, 0, 1)[None], kernel_size=2, stride=2)[0]  # (C,H/2,W/2)
        # argmax selects lowest index on ties — exact v003.py spec!
        return torch.argmax(cnt, dim=0).to(torch.uint8)

    return hc, gc, _mode2x2(area_id, 7), _mode2x2(phys_id, 7)


def synthesize_macro_cuda(
    dirs: torch.Tensor,
    base_h: torch.Tensor,
    base_area_w: torch.Tensor,
    cell_m: float,
    seed: int = 1977,
    R: float = R_M,
    use_jfa: bool = True,
    thermal_iters: int = 8,
):
    """Full RTX 5090 pipeline: biomes + S^2 dunes + JFA cliff/wadi runs + thermal + 11-ch masks + physics ID."""
    lat = torch.abs(torch.asin(dirs[..., 1].clamp(-1.0, 1.0)))
    w_erg, w_jund, w_mesa, w_chott, w_flats, w_rng, w_cany = (base_area_w[..., k] for k in range(7))

    tect = _ss(0.40, 0.92, w_flats)
    rng_belt = ridged3_cuda(dirs, R / 88000.0, 3, seed + 2101)
    basin_n = fbm3_cuda(dirs, R / 64000.0, 3, seed + 2207)
    cany_belt = ridged3_cuda(dirs, R / 42000.0, 3, seed + 2311)
    erg_drift = fbm3_cuda(dirs, R / 75000.0, 3, seed + 2411)

    add_rng = tect * _ss(0.56, 0.80, rng_belt) * 0.85
    add_chott = tect * _ss(0.32, 0.56, -basin_n) * (0.45 + 0.55 * _ss(0.3, 1.1, lat)) * 0.72
    add_cany = tect * _ss(0.58, 0.82, cany_belt) * (1.0 - 0.7 * add_chott) * 0.55
    add_mesa = tect * _ss(0.44, 0.68, cany_belt) * (1.0 - add_rng) * 0.45
    add_erg = tect * _ss(0.22, 0.54, erg_drift) * (1.0 - add_rng - add_chott) * 0.45

    rem = (w_flats - (add_rng + add_chott + add_cany + add_mesa + add_erg)).clamp(min=0.0)
    ws = torch.stack([w_erg + add_erg, w_jund, w_mesa + add_mesa, w_chott + add_chott, rem, w_rng + add_rng, w_cany + add_cany], dim=-1)
    ws = ws / ws.sum(dim=-1, keepdim=True).clamp(min=1e-6)
    we, wj, wm, wc, wf, wr, wn = (ws[..., k] for k in range(7))
    area_id = torch.argmax(ws, dim=-1).to(torch.uint8)

    # S^2 seamless dunes
    cov = (0.18 + 0.74 * we + 0.14 * wf - 0.45 * wc).clamp(0.05, 0.98)
    dh_erg, inter_e, slip_e = eval_s2_erg_dunes_cuda(dirs, cov, seed, R)

    # Terraced sandstone mesas + canyons
    w_rock = wj + wm + wn
    plat_n = fbm3_cuda(dirs, R / 28000.0, 3, seed + 3041)
    slot_a = torch.abs(fbm3_cuda(dirs, R / 22000.0, 3, seed + 3067))
    mesa_mask = _ss(-0.08, 0.22, plat_n)
    canyon_floor = 1.0 - _ss(0.035, 0.14, slot_a)
    raw_elev = 260.0 * mesa_mask * (1.0 - 0.92 * canyon_floor)
    k = torch.floor(raw_elev / 48.0)
    f = raw_elev / 48.0 - k
    strat = (k + 0.12 * f + 0.88 * _ss(0.28, 0.39, f)) * 48.0
    h_rock = base_h + strat - 110.0 * canyon_floor * (wn / w_rock.clamp(min=1e-4))
    ledge_sig = _ss(0.45, 0.85, mesa_mask) * (1.0 - 0.85 * canyon_floor) * 0.68

    # Remote ranges
    r1 = ridged3_cuda(dirs, R / 32000.0, 4, seed + 3203)
    h_range = base_h + 680.0 * r1.pow(1.35)

    # Chott basin
    bn = fbm3_cuda(dirs, R / 18000.0, 3, seed + 3301)
    rel_b = base_h - 118.0 + 38.0 * bn
    pan_sig = 1.0 - _ss(8.0, 26.0, rel_b)
    shore_sig = _ss(6.0, 14.0, rel_b) * (1.0 - _ss(22.0, 36.0, rel_b))
    h_chott = base_h * (1.0 - pan_sig) + (112.0 + 0.6 * bn) * pan_sig + 4.5 * torch.sin(rel_b * 0.42) * shore_sig

    # Flats wadis + yardangs
    wd = torch.abs(fbm3_cuda(dirs, R / 16000.0, 3, seed + 3511))
    wadi_sig = 1.0 - _ss(0.015, 0.075, wd)
    h_flat = base_h - 16.0 * wadi_sig + 14.0 * fbm3_cuda(dirs, R / 22000.0, 3, seed + 3541)

    h = we * (base_h + dh_erg) + w_rock * h_rock + wr * h_range + wc * h_chott + wf * h_flat

    # Optional GPU Jump-Flooding distance from cliff/canyon lines for scree/deposit aprons
    if use_jfa:
        jfa_dist = jfa_distance_cuda((canyon_floor > 0.5) & (w_rock > 0.25), cell_m)
        apron_w = 1.0 - _ss(0.0, 1600.0, jfa_dist)
    else:
        apron_w = torch.zeros_like(h)

    # Parallel checkerboard thermal repose
    hard_mask = (ledge_sig * w_rock > 0.35).float()
    if thermal_iters > 0:
        h = thermal_checkerboard_cuda(h, hard_mask, cell_m, repose_deg=34.0, iters=thermal_iters)

    # Slope & 11-channel GROUND masks
    gy, gx = torch.gradient(h, spacing=float(cell_m))
    slope_deg = torch.rad2deg(torch.atan(torch.hypot(gx, gy)))
    thr = 18.0 if cell_m <= 100 else (7.5 if cell_m <= 400 else 3.2)
    age = (0.5 + 0.5 * fbm3_cuda(dirs, R / 24000.0, 3, seed + 3607)).clamp(0.0, 1.0)

    salt_m = (wc * pan_sig).clamp(0.0, 1.0)
    sand_m = (we * (1.0 - 0.82 * inter_e) + wf * (0.18 + 0.22 * (1.0 - age)) + canyon_floor * 0.55 * w_rock).clamp(0.0, 1.0) * (1.0 - salt_m)
    silt_m = (wc * shore_sig * 0.85 + wf * wadi_sig * 0.55).clamp(0.0, 1.0)
    deposit_m = (wf * wadi_sig * 0.72 + canyon_floor * 0.65 * w_rock + 0.35 * apron_w).clamp(0.0, 1.0)
    fresh_m = (0.55 * wadi_sig * wf + 0.40 * slip_e * we + 0.35 * canyon_floor * w_rock).clamp(0.0, 1.0)
    gravel_m = ((1.0 - salt_m) * (0.48 * wf + 0.92 * we * inter_e + 0.25 * w_rock + 0.30 * wr)).clamp(0.0, 1.0)
    pave_m = ((1.0 - salt_m) * (1.0 - 0.85 * sand_m) * (0.42 * wf * age + 0.55 * we * inter_e * age)).clamp(0.0, 1.0)
    ledge_m = (ledge_sig * w_rock).clamp(0.0, 1.0)
    rock_m = torch.maximum(_ss(thr * 0.75, thr * 1.45, slope_deg) * (1.0 - salt_m) * (1.0 - 0.55 * sand_m), 0.55 * ledge_m)
    talus_m = (_ss(thr * 0.35, thr * 0.85, slope_deg) * (1.0 - 0.65 * rock_m) * (1.0 - salt_m) + 0.28 * apron_w).clamp(0.0, 1.0)
    varnish_m = (age * (0.48 * pave_m + 0.40 * ledge_m + 0.38 * rock_m) * (1.0 - 0.85 * fresh_m)).clamp(0.0, 1.0)

    ground = torch.stack([rock_m, talus_m, gravel_m, pave_m, varnish_m, sand_m, silt_m, deposit_m, fresh_m, salt_m, ledge_m], dim=-1)

    # Categorical physics IDs 0..6 matching v003.PHYSICS = [sand, dune_sand, gravel, hardpan, salt_crust, mud, rock]
    phys = torch.zeros_like(area_id)
    phys = torch.where(we > 0.45, torch.full_like(phys, 1), phys)
    phys = torch.where(gravel_m > 0.45, torch.full_like(phys, 2), phys)
    phys = torch.where(pave_m > 0.40, torch.full_like(phys, 3), phys)
    phys = torch.where(silt_m > 0.35, torch.full_like(phys, 5), phys)
    phys = torch.where(rock_m > 0.40, torch.full_like(phys, 6), phys)
    phys = torch.where(salt_m > 0.45, torch.full_like(phys, 4), phys)
    return h, ground, area_id, phys
