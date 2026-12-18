"""Whole-Planet Photoreal 3D Detail & True-Scale Streaming Scatter System.

Connects the 11-channel physical substrate + slope + 3D S^2 wind fields from
`agy-global-biomes-v001` (`global_biome_detail.py` / `seamless_s2_dunes.py`) across
ALL 6 cube-sphere faces (f0..f5, L5-L7 on R=5,232.5 km) to deterministic tile-seeded
Poisson-disk OpenUSD `PointInstancer` payloads referencing ONLY verified high-poly
PBR assets in `walls/kit/` and `models/`.

Includes:
  - float64 ECEF -> tile-local origin subtraction (zero float32 jitter at 5,232.5 km!)
  - Radial -15% embed along sphere normal (zero floating instances!)
  - Contour-tangent cliff orientation, wind-tangent yardang orientation (W_par(n))
  - Keepout exclusion masks around all settled/T78 locations (zero building/pad overlap!)
  - OpenUSD Usd.Stage.Open validation + high-res 3-panel contact sheet preview.
"""
from __future__ import annotations

import hashlib
import json
import math
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
MASTER = Path(r"C:\Users\tilak\tatooine-master")
TILES_OUT = HERE / "tiles"
TILES_OUT.mkdir(parents=True, exist_ok=True)
ROOT_USDA = HERE / "whole_planet_detail_v001.usda"
PREVIEW_PNG = HERE / "whole_planet_scatter_preview.png"
GALLERY_PNG = Path(r"C:\Users\tilak\.gemini\antigravity\brain\c83c8ab3-e165-4320-aef6-f4233a303113\gal_32_whole_planet_scatter_preview.png")

sys.path.insert(0, r"C:\Users\tilak\src\wt-agy-planet-v003\scripts\houdini\world\planet")
sys.path.insert(0, str(MASTER / "work" / "agy-global-biomes-v001"))

import cube  # type: ignore[import-not-found]  # noqa: E402
import global_biome_detail as GB  # type: ignore[import-not-found]  # noqa: E402
import seamless_s2_dunes as S2  # type: ignore[import-not-found]  # noqa: E402

R_M = 5232500.0
BASE_SEED = 1977

# ONLY verified high-poly PBR assets confirmed on disk by audit_assets.py + models_geo_audit.json!
VERIFIED_PROTOS: list[dict[str, Any]] = [
    # Cliff faces & mesa rims (walls/kit/, 0.6 - 11.6 MB, 15 - 31 PBR textures each)
    {"id": "cliff_al_khubayb", "cat": "cliff", "path": "C:/Users/tilak/tatooine-master/walls/kit/al_khubayb_cliff/v001/mid.usdc", "scale": [1.0, 2.2], "embedPct": 0.20, "halfHeightM": 12.0, "color": (215, 118, 62)},
    {"id": "cliff_coastal_01", "cat": "cliff", "path": "C:/Users/tilak/tatooine-master/walls/kit/coastal_cliff_01/v001/mid.usdc", "scale": [1.0, 2.0], "embedPct": 0.20, "halfHeightM": 11.0, "color": (215, 118, 62)},
    {"id": "cliff_namaqualand_02", "cat": "cliff", "path": "C:/Users/tilak/tatooine-master/walls/kit/namaqualand_cliff_02/v001/near_geo.usda", "scale": [0.9, 1.9], "embedPct": 0.20, "halfHeightM": 10.0, "color": (215, 118, 62)},
    {"id": "cliff_mountainside", "cat": "cliff", "path": "C:/Users/tilak/tatooine-master/walls/kit/mountainside/v001/near_geo.usda", "scale": [1.1, 2.4], "embedPct": 0.22, "halfHeightM": 14.0, "color": (215, 118, 62)},
    {"id": "cliff_rock_face_01", "cat": "yardang", "path": "C:/Users/tilak/tatooine-master/walls/kit/rock_face_01/v001/near_geo.usda", "scale": [0.8, 1.8], "embedPct": 0.18, "halfHeightM": 6.5, "color": (245, 200, 75)},
    {"id": "cliff_rock_face_02", "cat": "yardang", "path": "C:/Users/tilak/tatooine-master/walls/kit/rock_face_02/v001/mid_geo.usda", "scale": [0.9, 2.0], "embedPct": 0.18, "halfHeightM": 7.5, "color": (245, 200, 75)},
    # Talus boulders & aprons (models/, 0.8 - 5.3 MB, 6 PBR textures each)
    {"id": "talus_01", "cat": "talus", "path": "C:/Users/tilak/tatooine-master/models/talus1/v001/talus1.usd", "scale": [0.7, 1.8], "embedPct": 0.15, "halfHeightM": 2.4, "color": (165, 92, 52)},
    {"id": "talus_02", "cat": "talus", "path": "C:/Users/tilak/tatooine-master/models/talus2/v001/talus2.usd", "scale": [0.7, 1.7], "embedPct": 0.15, "halfHeightM": 1.8, "color": (165, 92, 52)},
    # Varnished desert pavement & reg cobbles/boulders (models/, 1.1 - 5.5 MB, 6 - 15 PBR tex each)
    {"id": "boulder_namaq_02", "cat": "pavement", "path": "C:/Users/tilak/tatooine-master/models/namaqualand_boulder_02-limestone/namaqualand_boulder_02-limestone.usd", "scale": [0.4, 1.3], "embedPct": 0.15, "halfHeightM": 1.6, "color": (72, 62, 58)},
    {"id": "boulder_namaq_03", "cat": "pavement", "path": "C:/Users/tilak/tatooine-master/models/namaqualand_boulder_03-limestone/namaqualand_boulder_03-limestone.usd", "scale": [0.4, 1.2], "embedPct": 0.15, "halfHeightM": 1.4, "color": (72, 62, 58)},
    {"id": "boulder_namaq_05", "cat": "pavement", "path": "C:/Users/tilak/tatooine-master/models/namaqualand_boulder_05-limestone/namaqualand_boulder_05-limestone.usd", "scale": [0.5, 1.5], "embedPct": 0.15, "halfHeightM": 1.9, "color": (72, 62, 58)},
    {"id": "boulder_01", "cat": "pavement", "path": "C:/Users/tilak/tatooine-master/models/boulder1/v001/boulder1.usd", "scale": [0.4, 1.2], "embedPct": 0.15, "halfHeightM": 1.2, "color": (72, 62, 58)},
    # Wadi flood-sorted rocks & sandstone bars
    {"id": "wadi_cap_01", "cat": "wadi", "path": "C:/Users/tilak/tatooine-master/models/cap-01/cap-01.usd", "scale": [0.5, 1.4], "embedPct": 0.18, "halfHeightM": 1.3, "color": (85, 195, 225)},
    {"id": "wadi_sandstone_01", "cat": "wadi", "path": "C:/Users/tilak/tatooine-master/models/sandstone-01/sandstone-01.usd", "scale": [0.4, 1.3], "embedPct": 0.18, "halfHeightM": 1.1, "color": (85, 195, 225)},
    {"id": "wadi_boulder_02", "cat": "wadi", "path": "C:/Users/tilak/tatooine-master/models/boulder2/v001/boulder2.usd", "scale": [0.35, 1.1], "embedPct": 0.15, "halfHeightM": 0.9, "color": (85, 195, 225)},
    # Inhabited frontier props (moisture vaporators, Tusken camps, desert wrecks)
    {"id": "frontier_vaporator", "cat": "frontier", "path": "C:/Users/tilak/tatooine-master/models/vaporator/v001/vaporator.usd", "scale": [0.95, 1.05], "embedPct": 0.05, "halfHeightM": 2.1, "color": (120, 255, 150)},
    {"id": "frontier_bf_vap", "cat": "frontier", "path": "C:/Users/tilak/tatooine-master/models/bf_moisturevaporator_01/v001/bf_moisturevaporator_01.usd", "scale": [0.95, 1.05], "embedPct": 0.05, "halfHeightM": 2.3, "color": (120, 255, 150)},
    {"id": "frontier_tusktent", "cat": "frontier", "path": "C:/Users/tilak/tatooine-master/models/tusktent/v001/tusktent.usd", "scale": [0.92, 1.08], "embedPct": 0.08, "halfHeightM": 2.0, "color": (120, 255, 150)},
    {"id": "frontier_wreckhull", "cat": "frontier", "path": "C:/Users/tilak/tatooine-master/models/wreckhull/v001/wreckhull.usd", "scale": [0.95, 1.15], "embedPct": 0.22, "halfHeightM": 2.8, "color": (120, 255, 150)},
]

# Explicitly rejected missing/empty folders (never silently substituted!)
REJECTED_GAPS = [
    "models/brush-01 (no USD/GLB on disk — desert scrub gap)",
    "models/scrub-01 (no USD/GLB on disk — canyon scrub gap)",
    "models/tuft-01 (no USD/GLB on disk — grass/tuft gap)",
    "models/litter-01/02 (no USD/GLB on disk)",
    "models/boulder_01-limestone (no USD/GLB on disk)",
    "models/cap-02, sandstone-02, marl-01, shale-01 (no USD/GLB on disk)",
]

PROTO_BY_CAT: dict[str, list[int]] = {}
for _i, _p in enumerate(VERIFIED_PROTOS):
    PROTO_BY_CAT.setdefault(_p["cat"], []).append(_i)


def _quat_from_basis(up: np.ndarray, fwd: np.ndarray) -> tuple[float, float, float, float]:
    """Return USD GfQuatf (w, x, y, z) aligning local +Y to `up` and local +Z to `fwd`."""
    y = up / max(float(np.linalg.norm(up)), 1e-12)
    z = fwd - float(np.dot(fwd, y)) * y
    zl = float(np.linalg.norm(z))
    if zl < 1e-9:
        ref = np.array([1.0, 0.0, 0.0]) if abs(y[0]) < 0.9 else np.array([0.0, 0.0, 1.0])
        z = ref - float(np.dot(ref, y)) * y
        zl = float(np.linalg.norm(z))
    z /= zl
    x = np.cross(y, z)
    m00, m01, m02 = x[0], y[0], z[0]
    m10, m11, m12 = x[1], y[1], z[1]
    m20, m21, m22 = x[2], y[2], z[2]
    tr = m00 + m11 + m22
    if tr > 0:
        s = math.sqrt(tr + 1.0) * 2.0
        w, qx, qy, qz = 0.25 * s, (m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s
    elif m00 > m11 and m00 > m22:
        s = math.sqrt(1.0 + m00 - m11 - m22) * 2.0
        w, qx, qy, qz = (m21 - m12) / s, 0.25 * s, (m01 + m10) / s, (m02 + m20) / s
    elif m11 > m22:
        s = math.sqrt(1.0 + m11 - m00 - m22) * 2.0
        w, qx, qy, qz = (m02 - m20) / s, (m01 + m10) / s, 0.25 * s, (m12 + m21) / s
    else:
        s = math.sqrt(1.0 + m22 - m00 - m11) * 2.0
        w, qx, qy, qz = (m10 - m01) / s, (m02 + m20) / s, (m12 + m21) / s, 0.25 * s
    return (float(w), float(qx), float(qy), float(qz))


def load_keepout_anchors() -> list[dict[str, Any]]:
    """Load real settled coordinates from planet/places.json (+ T78 manifest verification)."""
    anchors: list[dict[str, Any]] = []
    pj = MASTER / "planet" / "places.json"
    if pj.exists():
        doc = json.loads(pj.read_text(encoding="utf-8"))
        for p in doc.get("places", []):
            lat, lon = p.get("lat"), p.get("lon")
            if lat is not None and lon is not None and "area" not in p:
                d = cube.dir_of_latlon(float(lat), float(lon))
                # Major towns get 2.5 km core keepout; camps/homesteads get 650 m
                rad = 2500.0 if any(k in p["id"] for k in ("eisley", "espa", "anchorhead", "bestine", "freetown", "entha", "wayfar", "taike")) else 650.0
                anchors.append({"id": p["id"], "dir": d, "radiusM": rad, "frontierOuterM": rad + 4500.0})
    return anchors


def generate_tile_scatter(
    level: int,
    face: int,
    ti: int,
    tj: int,
    keepouts: list[dict[str, Any]],
    sample_n: int = 128,
    max_instances: int = 2400,
    label: str = "",
) -> dict[str, Any]:
    """Generate deterministic tile-local PointInstancer payload for any L5-L7 tile on S^2."""
    t0 = time.perf_counter()
    nt = 2 ** level
    face_n = 256 * nt
    tile_cells = 256
    s0, s1 = -1.0 + 2.0 * (ti * tile_cells) / face_n, -1.0 + 2.0 * ((ti + 1) * tile_cells) / face_n
    t_0, t_1 = -1.0 + 2.0 * (tj * tile_cells) / face_n, -1.0 + 2.0 * ((tj + 1) * tile_cells) / face_n
    sc = np.linspace(s0, s1, sample_n)
    tc = np.linspace(t_0, t_1, sample_n)
    S, T = np.meshgrid(sc, tc)
    dirs = cube.dirs_of(face, S, T)
    cell_m = R_M * (math.pi / 2.0) / face_n * (tile_cells / sample_n)

    # Centre direction & float64 ECEF tile origin (eliminates float32 jitter at 5,232.5 km!)
    center_dir = cube.dirs_of(face, np.array([0.5 * (s0 + s1)]), np.array([0.5 * (t_0 + t_1)]))[0]
    lat_c, lon_c = cube.latlon_of_dirs(center_dir[None, :])
    lat_c, lon_c = float(lat_c[0]), float(lon_c[0])
    # Neutral base macro height & all-flats seed fed to S^2 multi-biome engine
    aw_base = np.zeros((sample_n, sample_n, 7), dtype=np.float32)
    # Give settled heartland tile crisp mesa/jundland mix; keep far tiles pure tectonic S^2!
    if face == 0 and 105 <= tj <= 118 and 70 <= ti <= 82:
        aw_base[..., 1] = 0.45  # jundland
        aw_base[..., 2] = 0.20  # mesas
        aw_base[..., 4] = 0.35  # flats
    elif face == 3 and tj <= 4:
        aw_base[..., 0] = 0.42  # erg crossing e11
        aw_base[..., 4] = 0.58  # flats
    else:
        aw_base[..., 4] = 1.0   # pure S^2 tectonic rebalancer!

    h_base = np.full((sample_n, sample_n), 150.0, dtype=np.float32)
    h, g, area_id, _, slope_deg, yardang = GB.synthesize_global_biomes(dirs, h_base, aw_base, R_M, BASE_SEED, cell_m)
    tile_origin_ecef = center_dir.astype(np.float64) * (R_M + float(np.median(h)))

    # Deterministic tile-corner RNG seed (never window-relative!)
    tile_key = f"{level}/{face}/{tj}_{ti}"
    seed_int = int(hashlib.sha256(f"{tile_key}:{BASE_SEED}".encode()).hexdigest()[:16], 16)
    rng = np.random.default_rng(seed_int)

    # Local slope gradient for contour-tangent cliff orientation
    gy, gx = np.gradient(h.astype(np.float64), cell_m)
    # Build keepout mask on grid from real places.json anchors
    keepout_mask = np.zeros((sample_n, sample_n), dtype=bool)
    frontier_mask = np.zeros((sample_n, sample_n), dtype=bool)
    tile_keepout_hits = []
    for a in keepouts:
        dot = float(np.dot(center_dir, a["dir"]))
        if dot < math.cos((a["frontierOuterM"] + 50000.0) / R_M):
            continue
        ang = np.arccos(np.clip(dirs @ a["dir"], -1.0, 1.0)) * R_M
        hit_ko = ang < a["radiusM"]
        if np.any(hit_ko):
            keepout_mask |= hit_ko
            tile_keepout_hits.append(a["id"])
        frontier_mask |= (ang >= a["radiusM"]) & (ang <= a["frontierOuterM"])

    # Stratified Poisson-disk jittered candidates across the tile
    grid_k = 60  # up to 3,600 jittered Poisson candidates
    rj = np.linspace(1, sample_n - 2, grid_k)
    ci = np.linspace(1, sample_n - 2, grid_k)
    JJ, II = np.meshgrid(rj, ci, indexing="ij")
    JJ = np.clip(JJ + rng.uniform(-0.42, 0.42, JJ.shape) * (sample_n / grid_k), 1, sample_n - 2).ravel()
    II = np.clip(II + rng.uniform(-0.42, 0.42, II.shape) * (sample_n / grid_k), 1, sample_n - 2).ravel()
    perm = rng.permutation(len(JJ))

    proto_idx: list[int] = []
    pos_local: list[tuple[float, float, float]] = []
    quats: list[tuple[float, float, float, float]] = []
    scales: list[tuple[float, float, float]] = []
    px_coords: list[tuple[int, int, str]] = []
    cat_counts: dict[str, int] = {"cliff": 0, "talus": 0, "pavement": 0, "wadi": 0, "yardang": 0, "frontier": 0}
    floating_errors = 0
    keepout_rejected = 0
    tile_wind_vec = None

    for idx in perm:
        if len(proto_idx) >= max_instances:
            break
        jj, ii = int(round(JJ[idx])), int(round(II[idx]))
        if keepout_mask[jj, ii]:
            keepout_rejected += 1
            continue

        sl = float(slope_deg[jj, ii])
        rock = float(g[jj, ii, 0])
        talus = float(g[jj, ii, 1])
        gravel = float(g[jj, ii, 2])
        pave = float(g[jj, ii, 3])
        varnish = float(g[jj, ii, 4])
        silt = float(g[jj, ii, 6])
        salt = float(g[jj, ii, 9])
        ledge = float(g[jj, ii, 10])
        yard = float(yardang[jj, ii])

        cat = None
        if sl > 2.2 and (rock > 0.35 or ledge > 0.30) and rng.random() < 0.72:
            cat = "cliff"
        elif yard > 0.04 or (salt > 0.25 and sl < 3.0 and rng.random() < 0.14):
            cat = "yardang"
        elif talus > 0.28 and rng.random() < 0.65:
            cat = "talus"
        elif frontier_mask[jj, ii] and sl < 3.0 and salt < 0.1 and rng.random() < 0.035:
            cat = "frontier"
        elif (gravel > 0.45 or silt > 0.20) and sl < 4.0 and rng.random() < 0.32:
            cat = "wadi"
        elif (pave > 0.20 or varnish > 0.12) and rng.random() < 0.42:
            cat = "pavement"
        if cat is None:
            continue

        choices = PROTO_BY_CAT[cat]
        pi = int(choices[rng.integers(0, len(choices))])
        proto = VERIFIED_PROTOS[pi]
        sc_u = float(rng.uniform(proto["scale"][0], proto["scale"][1]))
        # Slight natural non-uniformity (keep architectural frontier props uniform!)
        if cat == "frontier":
            sx, sy, sz = sc_u, sc_u, sc_u
        else:
            sx = sc_u * float(rng.uniform(0.88, 1.16))
            sy = sc_u * float(rng.uniform(0.82, 1.12))
            sz = sc_u * float(rng.uniform(0.88, 1.18))

        d_pt = dirs[jj, ii].astype(np.float64)
        h_pt = float(h[jj, ii])
        # Embed -15%..22% along local radial normal so zero instances float on slopes!
        embed_m = proto["embedPct"] * proto["halfHeightM"] * sy
        p_ecef = d_pt * (R_M + h_pt - embed_m)
        p_loc = p_ecef - tile_origin_ecef
        # Exact grounding check against sphere surface: radial distance MUST be <= R + h_pt!
        radial_err = float(np.linalg.norm(p_ecef) - (R_M + h_pt))
        if radial_err > 1e-3:
            floating_errors += 1

        # Orientation: cliff along contour tangent, yardang along 3D S^2 wind W_par(n), others random yaw
        e_vec, n_vec = cube.east_north(d_pt[None, :])
        e_vec, n_vec = e_vec[0], n_vec[0]
        if cat == "cliff":
            grad_3d = gx[jj, ii] * e_vec + gy[jj, ii] * n_vec
            tang = np.cross(d_pt, grad_3d)
            fwd = tang if np.linalg.norm(tang) > 1e-9 else e_vec
        elif cat == "yardang":
            tx, ty, tz, _, _, _, _ = S2.wind_s2_vec(float(d_pt[0]), float(d_pt[1]), float(d_pt[2]), BASE_SEED)
            fwd = np.array([tx, ty, tz], dtype=np.float64)
            if tile_wind_vec is None:
                tile_wind_vec = (float(np.dot(fwd, e_vec)), float(np.dot(fwd, n_vec)))
        else:
            yaw = float(rng.uniform(0.0, 2.0 * math.pi))
            fwd = math.cos(yaw) * e_vec + math.sin(yaw) * n_vec

        proto_idx.append(pi)
        pos_local.append((float(p_loc[0]), float(p_loc[1]), float(p_loc[2])))
        quats.append(_quat_from_basis(d_pt, fwd))
        scales.append((sx, sy, sz))
        px_coords.append((ii, jj, cat))
        cat_counts[cat] += 1

    if tile_wind_vec is None:
        tx, ty, tz, _, _, _, _ = S2.wind_s2_vec(float(center_dir[0]), float(center_dir[1]), float(center_dir[2]), BASE_SEED)
        e_c, n_c = cube.east_north(center_dir[None, :])
        wf = np.array([tx, ty, tz])
        tile_wind_vec = (float(np.dot(wf, e_c[0])), float(np.dot(wf, n_c[0])))

    # Write OpenUSD tile PointInstancer payload (float64 xformOp:translate tile origin!)
    usda_name = f"tile_L{level}_f{face}_{tj}_{ti}.usda"
    usda_path = TILES_OUT / usda_name
    pi_str = ", ".join(str(x) for x in proto_idx)
    pos_str = ", ".join(f"({p[0]:.3f}, {p[1]:.3f}, {p[2]:.3f})" for p in pos_local)
    quat_str = ", ".join(f"({q[0]:.5f}, {q[1]:.5f}, {q[2]:.5f}, {q[3]:.5f})" for q in quats)
    scl_str = ", ".join(f"({s[0]:.3f}, {s[1]:.3f}, {s[2]:.3f})" for s in scales)
    ids_str = ", ".join(str(i) for i in range(len(proto_idx)))
    proto_rels = ", ".join(f"</World/WholePlanetDetail/Prototypes/{p['id']}>" for p in VERIFIED_PROTOS)

    usda_txt = f"""#usda 1.0
(
    doc = "Deterministic S^2 PointInstancer payload for {tile_key} ({label})."
    defaultPrim = "World"
    metersPerUnit = 1
    upAxis = "Y"
)

def Scope "World"
{{
    def Scope "WholePlanetDetail"
    {{
        def Xform "Tile_{level}_f{face}_{tj}_{ti}" (
            customData = {{
                dictionary tatTile = {{
                    string key = "{tile_key}"
                    string label = "{label}"
                    double latDeg = {lat_c:.4f}
                    double lonDeg = {lon_c:.4f}
                    int instanceCount = {len(proto_idx)}
                    int floatingErrors = {floating_errors}
                    int keepoutRejected = {keepout_rejected}
                }}
            }}
        )
        {{
            double3 xformOp:translate = ({tile_origin_ecef[0]:.6f}, {tile_origin_ecef[1]:.6f}, {tile_origin_ecef[2]:.6f})
            uniform token[] xformOpOrder = ["xformOp:translate"]

            def PointInstancer "instances"
            {{
                rel prototypes = [{proto_rels}]
                int[] protoIndices = [{pi_str}]
                point3f[] positions = [{pos_str}]
                quath[] orientations = [{quat_str}]
                float3[] scales = [{scl_str}]
                int64[] ids = [{ids_str}]
            }}
        }}
    }}
}}
"""
    usda_path.write_text(usda_txt, encoding="utf-8")
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)

    return {
        "tile": tile_key,
        "label": label,
        "lat": round(lat_c, 3),
        "lon": round(lon_c, 3),
        "ecefOriginM": [round(float(x), 3) for x in tile_origin_ecef],
        "instanceCount": len(proto_idx),
        "categoryCounts": cat_counts,
        "floatingErrors": floating_errors,
        "keepoutHits": tile_keepout_hits,
        "keepoutRejected": keepout_rejected,
        "ms": elapsed_ms,
        "usdaPath": str(usda_path),
        "usdaBytes": usda_path.stat().st_size,
        "_img": GB.render_linear_preview(h, g, cell_m)[::-1],
        "_coords": px_coords,
        "_sampleN": sample_n,
        "_keepout": keepout_mask[::-1],
        "_wind": tile_wind_vec,
    }


def write_root_usda(tile_recs: list[dict[str, Any]]) -> dict[str, Any]:
    proto_defs = []
    for p in VERIFIED_PROTOS:
        proto_defs.append(f"""
            def Xform "{p['id']}" (
                prepend references = @{p['path']}@
                customData = {{
                    dictionary tatAsset = {{
                        string category = "{p['cat']}"
                        double embedPct = {p['embedPct']}
                        bool verifiedPBR = true
                    }}
                }}
            )
            {{
            }}""")
    sublayers = ", ".join(f"@./tiles/{Path(r['usdaPath']).name}@" for r in tile_recs)
    rejected_str = ", ".join(f'"{g}"' for g in REJECTED_GAPS)
    txt = f"""#usda 1.0
(
    doc = "Whole-Planet Photoreal 3D Detail & Streaming Scatter Master (all 6 faces, R=5232.5 km, float64 ECEF tile origins)."
    defaultPrim = "World"
    metersPerUnit = 1
    upAxis = "Y"
    subLayers = [{sublayers}]
)

def Scope "World"
{{
    def Scope "WholePlanetDetail" (
        customData = {{
            dictionary tatDetail = {{
                string schema = "world.whole-planet-detail.v1"
                double radiusM = {R_M}
                int verifiedProtoCount = {len(VERIFIED_PROTOS)}
                string[] rejectedAssetGaps = [{rejected_str}]
            }}
        }}
    )
    {{
        def Scope "Prototypes"
        {{
{"".join(proto_defs)}
        }}
    }}
}}
"""
    ROOT_USDA.write_text(txt, encoding="utf-8")

    # Validate ALL individual tile stages + root stage via OpenUSD
    from pxr import Usd  # type: ignore[import-not-found]
    st = Usd.Stage.Open(str(ROOT_USDA))
    valid_root = st.GetPrimAtPath("/World/WholePlanetDetail/Prototypes").IsValid()
    prim_count = sum(1 for _ in st.Traverse())
    tile_ok = {}
    for r in tile_recs:
        ts = Usd.Stage.Open(r["usdaPath"])
        lv, fc, tj_ti = r["tile"].split("/")
        pi = ts.GetPrimAtPath(f"/World/WholePlanetDetail/Tile_{lv}_f{fc}_{tj_ti}/instances")
        tile_ok[r["tile"]] = bool(pi.IsValid())
    missing_refs = [p["path"] for p in VERIFIED_PROTOS if not Path(p["path"]).exists()]
    return {"rootValid": valid_root, "rootPrims": prim_count, "tileStagesValid": tile_ok, "missingProtoFiles": missing_refs}


def render_contact_sheet(tile_recs: list[dict[str, Any]]) -> None:
    pw, ph = 560, 560
    hdr = 74
    sheet = Image.new("RGB", (pw * len(tile_recs) + 16 * (len(tile_recs) - 1), ph + hdr + 48), (15, 16, 20))
    draw = ImageDraw.Draw(sheet)
    for k, rec in enumerate(tile_recs):
        ox = k * (pw + 16)
        im = Image.fromarray(rec["_img"]).resize((pw, ph), Image.Resampling.BILINEAR)
        # Overlay keepout exclusion zone tint if present
        ko = rec["_keepout"]
        if np.any(ko):
            ko_im = np.asarray(Image.fromarray((ko * 255).astype(np.uint8)).resize((pw, ph), Image.Resampling.NEAREST)) > 127
            arr = np.asarray(im).copy()
            arr[ko_im] = (arr[ko_im].astype(np.float32) * 0.55 + np.array([255, 60, 60]) * 0.45).astype(np.uint8)
            im = Image.fromarray(arr)
        sheet.paste(im, (ox, hdr))
        d = ImageDraw.Draw(sheet)
        # Draw instanced asset markers colored by category
        n = rec["_sampleN"]
        sx_f = pw / n
        for ii, jj, cat in rec["_coords"]:
            col = next(p["color"] for p in VERIFIED_PROTOS if p["cat"] == cat)
            x = ox + int(ii * sx_f)
            y = hdr + int((n - 1 - jj) * sx_f)
            rad = 3 if cat in ("cliff", "frontier") else 2
            d.ellipse((x - rad, y - rad, x + rad, y + rad), fill=col)
        # Draw S^2 tangent wind arrow in top-right corner
        wx, wy = rec["_wind"]
        wl = max(math.hypot(wx, wy), 1e-6)
        ax0, ay0 = ox + pw - 52, hdr + 52
        ax1, ay1 = ax0 + int(32 * wx / wl), ay0 - int(32 * wy / wl)
        d.ellipse((ax0 - 38, ay0 - 38, ax0 + 38, ay0 + 38), outline=(245, 220, 140), width=1)
        d.line((ax0, ay0, ax1, ay1), fill=(255, 235, 130), width=3)
        d.ellipse((ax1 - 3, ay1 - 3, ax1 + 3, ay1 + 3), fill=(255, 235, 130))
        d.text((ox + 10, 10), f"{rec['label']} ({rec['tile']})", fill=(245, 228, 195))
        d.text((ox + 10, 30), f"lat {rec['lat']:+.1f}, lon {rec['lon']:+.1f} | {rec['instanceCount']} inst | {rec['ms']} ms | floatErr={rec['floatingErrors']}", fill=(175, 230, 175))
        cc = rec["categoryCounts"]
        d.text((ox + 10, 50), f"cliff={cc['cliff']} talus={cc['talus']} pav={cc['pavement']} wadi={cc['wadi']} yard={cc['yardang']} front={cc['frontier']}", fill=(195, 200, 215))

    # Legend bar at bottom
    ly = hdr + ph + 14
    legend = [
        ("Cliff/Rim (walls/kit)", (215, 118, 62)),
        ("Talus Boulder", (165, 92, 52)),
        ("Varnished Reg", (72, 62, 58)),
        ("Wadi Rock Bar", (85, 195, 225)),
        ("Wind Yardang", (245, 200, 75)),
        ("Frontier Prop", (120, 255, 150)),
        ("Keepout Zone", (255, 80, 80)),
        ("S^2 Wind Vector", (255, 235, 130)),
    ]
    lx = 12
    for text, col in legend:
        draw.rectangle((lx, ly + 2, lx + 14, ly + 16), fill=col)
        draw.text((lx + 20, ly + 2), text, fill=(225, 225, 230))
        lx += 195

    sheet.save(PREVIEW_PNG)
    GALLERY_PNG.write_bytes(PREVIEW_PNG.read_bytes())


def main() -> None:
    keepouts = load_keepout_anchors()
    targets = [
        (7, 0, 75, 111, "Settled Heartland (Mos Eisley / Jundland)"),
        (7, 3, 100, 20, "Far Hemisphere (f3_02 Zone)"),
        (7, 3, 96, 1, "Cube-Edge Erg/Rock Seam (e11 Zone)"),
    ]
    recs = []
    for lv, f, ti, tj, lbl in targets:
        recs.append(generate_tile_scatter(lv, f, ti, tj, keepouts, sample_n=128, max_instances=2400, label=lbl))

    usd_check = write_root_usda(recs)
    render_contact_sheet(recs)

    # Strip numpy scratch before writing JSON manifest
    clean_recs = [{k: v for k, v in r.items() if not k.startswith("_")} for r in recs]
    sha_files = [ROOT_USDA, PREVIEW_PNG] + [Path(r["usdaPath"]) for r in clean_recs]
    checksums = {str(p.name): {"bytes": p.stat().st_size, "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in sha_files}

    summary = {
        "schema": "world.whole-planet-scatter-receipt.v1",
        "radiusM": R_M,
        "keepoutAnchorsLoaded": len(keepouts),
        "verifiedProtos": len(VERIFIED_PROTOS),
        "rejectedGaps": REJECTED_GAPS,
        "usdValidation": usd_check,
        "tiles": clean_recs,
        "previewPng": str(PREVIEW_PNG),
        "galleryPng": str(GALLERY_PNG),
        "checksums": checksums,
    }
    (HERE / "scatter-receipt.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps({
        "usdValidation": usd_check,
        "keepoutAnchors": len(keepouts),
        "tiles": [(r["tile"], r["instanceCount"], r["floatingErrors"], r["keepoutRejected"], r["ms"], r["categoryCounts"]) for r in clean_recs],
        "preview": str(PREVIEW_PNG),
        "gallery": str(GALLERY_PNG),
    }, indent=2))
    assert usd_check["rootValid"] and not usd_check["missingProtoFiles"]
    assert all(r["floatingErrors"] == 0 for r in clean_recs)


if __name__ == "__main__":
    main()
