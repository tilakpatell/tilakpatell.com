"""Audit & generate grounding patch + USD overrides for Tatooine key landmarks.

Read-only on all active worktrees and lane directories. Writes ONLY into
C:/Users/tilak/tatooine-master/work/agy-landmarks-scene-v001/.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import sys
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("PXR_WORK_THREAD_LIMIT", "1")

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom

MASTER = Path(r"C:\Users\tilak\tatooine-master")
OUT_DIR = MASTER / "work" / "agy-landmarks-scene-v001"
PLANET_SCRIPTS = Path(
    r"C:\Users\tilak\src\tilakpatell.com\.claude\worktrees\tatooine-world-assembly\scripts\houdini\world\planet"
)
sys.path.insert(0, str(PLANET_SCRIPTS))
import cube  # type: ignore
import geo  # type: ignore

R_M = 5_232_500.0
ANCHOR_LAT = 33.6
ANCHOR_LON = 8.0
NEAR_N = 65536
NEAR_I0 = 37120
NEAR_J0 = 56064
NEAR_SIZE = 2560


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class RegionPlaceSampler:
    """Samples 1 m land/region/v002/places/<name>/height.npy in region EN coords (x=east, z=north)."""

    def __init__(self) -> None:
        self.meta = json.loads((MASTER / "land/region/v002/heights.json").read_text(encoding="utf-8"))
        self._cache: dict[str, tuple[dict, np.ndarray, bool]] = {}

    def _detect_north_up(self, name: str, entry: dict, arr: np.ndarray) -> bool:
        # Verify row ordering on lars_homestead pit (x=2961.59, z_north=-3606.77, floor=2.437, lip=8.457)
        if name == "lars_homestead":
            x0, z0, size, n = entry["x0"], entry["z0"], entry["size"], entry["samples"]
            col = (2961.592497632524 - x0) / size * (n - 1)
            row_su = (-3606.77227892901 - z0) / size * (n - 1)
            row_nu = (z0 + size - (-3606.77227892901)) / size * (n - 1)
            h_su = float(arr[int(round(row_su)), int(round(col))])
            h_nu = float(arr[int(round(row_nu)), int(round(col))])
            # Pit floor is ~2.437 m; whichever is closer to 2.437 is the real orientation
            return abs(h_nu - 2.437) < abs(h_su - 2.437)
        return True

    def _load(self, name: str):
        if name not in self._cache:
            entry = next(t for t in self.meta["tiles"] if t["name"] == name)
            arr = np.load(MASTER / "land/region/v002" / entry["file"], mmap_mode="r")
            nu = self._detect_north_up("lars_homestead" if name == "lars_homestead" else name, entry, arr)
            if name != "lars_homestead":
                # Same generator as tiles/t_<i>_<k> (confirmed north-up)
                nu = self._load("lars_homestead")[2]
            self._cache[name] = (entry, arr, nu)
        return self._cache[name]

    def sample_en(self, name: str, east: float, north: float) -> tuple[float, bool]:
        entry, arr, nu = self._load(name)
        x0, z0, size, n = entry["x0"], entry["z0"], entry["size"], entry["samples"]
        if not (x0 <= east <= x0 + size and z0 <= north <= z0 + size):
            return float("nan"), False
        u = (east - x0) / size * (n - 1)
        v = ((z0 + size - north) if nu else (north - z0)) / size * (n - 1)
        i0 = min(max(int(math.floor(u)), 0), n - 2)
        j0 = min(max(int(math.floor(v)), 0), n - 2)
        fu, fv = u - i0, v - j0
        h = (
            (1 - fu) * (1 - fv) * float(arr[j0, i0])
            + fu * (1 - fv) * float(arr[j0, i0 + 1])
            + (1 - fu) * fv * float(arr[j0 + 1, i0])
            + fu * fv * float(arr[j0 + 1, i0 + 1])
        )
        return h, True

    def sample_usd(self, name: str, usd_x: float, usd_z: float) -> tuple[float, bool]:
        # USD Z = -north
        return self.sample_en(name, usd_x, -usd_z)


class NearSampler:
    """Samples 125.41 m planet/map/v002/near/{height,masks}.npy in EN or lat/lon."""

    def __init__(self) -> None:
        self.h = np.load(MASTER / "planet/map/v002/near/height.npy", mmap_mode="r")
        self.m = np.load(MASTER / "planet/map/v002/near/masks.npy", mmap_mode="r")

    def sample_latlon(self, lat: float, lon: float) -> dict | None:
        d = cube.dir_of_latlon(lat, lon)
        f, s, t = cube.face_of(d)
        if int(f) != 0:
            return None
        fc = (float(s) + 1.0) * 0.5 * NEAR_N - 0.5 - NEAR_I0
        fr = (float(t) + 1.0) * 0.5 * NEAR_N - 0.5 - NEAR_J0
        if not (0 <= fc <= NEAR_SIZE - 1 and 0 <= fr <= NEAR_SIZE - 1):
            return None
        i0 = min(max(int(math.floor(fc)), 0), NEAR_SIZE - 2)
        j0 = min(max(int(math.floor(fr)), 0), NEAR_SIZE - 2)
        fu, fv = fc - i0, fr - j0
        h = (
            (1 - fu) * (1 - fv) * float(self.h[j0, i0])
            + fu * (1 - fv) * float(self.h[j0, i0 + 1])
            + (1 - fu) * fv * float(self.h[j0 + 1, i0])
            + fu * fv * float(self.h[j0 + 1, i0 + 1])
        )
        jr, ir = int(round(fr)), int(round(fc))
        mk = self.m[jr, ir]
        return {
            "h_m": h,
            "near_ij": [int(NEAR_I0 + ir), int(NEAR_J0 + jr)],
            "rock": float(mk[0]) / 255.0,
            "sand_cover": float(mk[1]) / 255.0,
            "salt": float(mk[2]) / 255.0,
            "gravel": float(mk[3]) / 255.0,
            "dunes": float(mk[4]) / 255.0,
            "province": int(mk[7]),
        }

    def sample_usd(self, usd_x: float, usd_z: float) -> dict | None:
        lat, lon = geo.region_to_latlon(usd_x, -usd_z, ANCHOR_LAT, ANCHOR_LON, R_M)
        return self.sample_latlon(lat, lon)


def look_at_matrix(eye: tuple[float, float, float], target: tuple[float, float, float]) -> Gf.Matrix4d:
    """USD camera transform (camera looks along -Z, +Y up, row-vector convention)."""
    e = Gf.Vec3d(*eye)
    t = Gf.Vec3d(*target)
    fwd = (t - e).GetNormalized()
    world_up = Gf.Vec3d(0.0, 1.0, 0.0)
    right = (fwd ^ world_up).GetNormalized()
    up = (right ^ fwd).GetNormalized()
    back = -fwd
    return Gf.Matrix4d(
        right[0], right[1], right[2], 0.0,
        up[0], up[1], up[2], 0.0,
        back[0], back[1], back[2], 0.0,
        e[0], e[1], e[2], 1.0,
    )


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    reg = RegionPlaceSampler()
    near = NearSampler()

    # Check north-up orientation proof on Lars homestead pit
    lars_entry, lars_arr, lars_nu = reg._load("lars_homestead")
    pit_h_north_up, _ = reg.sample_usd("lars_homestead", 2961.592497632524, 3606.77227892901)
    lip_samples = [
        reg.sample_usd(
            "lars_homestead",
            2961.592497632524 + 13.0 * math.cos(a),
            3606.77227892901 + 13.0 * math.sin(a),
        )[0]
        for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)
    ]

    # Open legacy context.usda (no payload load)
    ctx = Usd.Stage.Open(str(MASTER / "stage/full/v004/context.usda"), load=Usd.Stage.LoadNone)
    xc = UsdGeom.XformCache()

    def get_cam(path: str):
        p = ctx.GetPrimAtPath(path)
        m = xc.GetLocalToWorldTransform(p)
        eye = m.Transform(Gf.Vec3d(0, 0, 0))
        fwd = m.TransformDir(Gf.Vec3d(0, 0, -1)).GetNormalized()
        return [float(eye[0]), float(eye[1]), float(eye[2])], [float(fwd[0]), float(fwd[1]), float(fwd[2])]

    def get_pos(stage, path: str):
        p = stage.GetPrimAtPath(path)
        if not p or not p.IsValid():
            return None
        return [float(v) for v in UsdGeom.XformCache().GetLocalToWorldTransform(p).Transform(Gf.Vec3d(0, 0, 0))]

    # Read actual PointInstancer positions from legacy placement USDs where applicable
    def instancer_summary(usd_rel: str, place_key: str):
        st = Usd.Stage.Open(str(MASTER / usd_rel), load=Usd.Stage.LoadNone)
        pts_all = []
        for prim in st.Traverse():
            if prim.IsA(UsdGeom.PointInstancer):
                pos = UsdGeom.PointInstancer(prim).GetPositionsAttr().Get()
                if pos:
                    for v in pos:
                        g_y, ok = reg.sample_usd(place_key, float(v[0]), float(v[2]))
                        if ok:
                            pts_all.append((prim.GetName(), float(v[0]), float(v[1]), float(v[2]), g_y, float(v[1]) - g_y))
        if not pts_all:
            return {"count": 0}
        deltas = [r[5] for r in pts_all]
        return {
            "count": len(pts_all),
            "delta_min_m": round(min(deltas), 4),
            "delta_median_m": round(float(np.median(deltas)), 4),
            "delta_max_m": round(max(deltas), 4),
            "worst_float": max(pts_all, key=lambda r: r[5]),
            "worst_sink": min(pts_all, key=lambda r: r[5]),
        }

    # Authoritative proof inputs
    lars_proof = json.loads((MASTER / "land/work/mgr-land-lars/v002/proof.json").read_text(encoding="utf-8"))
    espa_proof = json.loads((MASTER / "landmarks/work/mgr-landmarks/espa/v002/seats-readback.json").read_text(encoding="utf-8"))
    palace_cap_path = MASTER / "placement/work/mgr-land-palace/v001/cap-support.json"
    palace_cap = json.loads(palace_cap_path.read_text(encoding="utf-8")) if palace_cap_path.exists() else {}
    places_json = {p["id"]: p for p in json.loads((MASTER / "planet/places.json").read_text(encoding="utf-8"))["places"]}

    def v4_usd_xz(place_id: str) -> tuple[float, float]:
        p = places_json[place_id]
        e, n = geo.latlon_to_region(p["lat"], p["lon"], ANCHOR_LAT, ANCHOR_LON, R_M)
        return float(e), float(-n)

    # 1. LARS HOMESTEAD
    hs_stage = Usd.Stage.Open(str(MASTER / "placement/homestead.usd"), load=Usd.Stage.LoadNone)
    hs_court = get_pos(hs_stage, "/World/Placed/homestead/courtyard")
    hs_dome = get_pos(hs_stage, "/World/Placed/homestead/dome")
    hs_cam_eye, hs_cam_fwd = get_cam("/World/Cameras/homestead")
    hs_scale_pos = get_pos(ctx, "/World/Scale/homestead")
    hs_cam_ground_y, _ = reg.sample_usd("lars_homestead", hs_cam_eye[0], hs_cam_eye[2])
    hs_scale_ground_y, _ = reg.sample_usd("lars_homestead", hs_scale_pos[0], hs_scale_pos[2])
    hs_dome_ground_y, _ = reg.sample_usd("lars_homestead", hs_dome[0], hs_dome[2])
    hs_court_ground_y, _ = reg.sample_usd("lars_homestead", hs_court[0], hs_court[2])
    # Safe legacy camera: keep XY (2958, 3631), eye 1.75 m above terrain (8.46 + 1.75 = 10.21 m) aimed at dome/court rim
    hs_cam_fixed_eye = [hs_cam_eye[0], round(hs_cam_ground_y + 1.75, 4), hs_cam_eye[2]]
    hs_cam_fixed_aim = [hs_court[0], round(hs_dome_ground_y + 1.0, 4), hs_court[2]]
    # v4 Lars homestead camera (pivot -17341.6, 123.45346046811447, 47334.1; court local -38.4075, +6.7723)
    lars_v4_pivot = [-17341.6, float(lars_proof["seatY"]), 47334.1]
    lars_v4_court_xz = [lars_v4_pivot[0] - 38.407502367476, lars_v4_pivot[2] + 6.77227892901]
    lars_v4_dome_xz = [lars_v4_pivot[0] - 22.650578319281, lars_v4_pivot[2] + 3.993908086339]
    lars_v4_near = near.sample_usd(lars_v4_pivot[0], lars_v4_pivot[2])
    lars_v4_cam_eye = [round(lars_v4_court_xz[0] + 22.0, 3), round(lars_v4_pivot[1] + 2.2, 3), round(lars_v4_court_xz[1] + 24.0, 3)]
    lars_v4_cam_aim = [round(lars_v4_dome_xz[0], 3), round(lars_v4_pivot[1] + 0.5, 3), round(lars_v4_dome_xz[1], 3)]

    # 2. JABBA'S PALACE
    jp_stage = Usd.Stage.Open(str(MASTER / "placement/jabba_palace.usd"), load=Usd.Stage.LoadNone)
    jp_pi = UsdGeom.PointInstancer(jp_stage.GetPrimAtPath("/World/Placed/jabba_palace/palace_bf_jabba_palace"))
    jp_pi_pos = [float(v) for v in jp_pi.GetPositionsAttr().Get()[0]]
    jp_ctx_pos = get_pos(ctx, "/World/Context/palace_bf_jabba_palace")
    jp_scale_pos = get_pos(ctx, "/World/Scale/palace")
    jp_cam_eye, jp_cam_fwd = get_cam("/World/Cameras/palace")
    jp_ground_at_ctx, _ = reg.sample_usd("jabba_palace", jp_ctx_pos[0], jp_ctx_pos[2])
    jp_ground_at_cam, _ = reg.sample_usd("jabba_palace", jp_cam_eye[0], jp_cam_eye[2])
    jp_ground_at_scale, _ = reg.sample_usd("jabba_palace", jp_scale_pos[0], jp_scale_pos[2])
    # Measure terrain footprint ring (r=20..70 m) around legacy palace center
    jp_ring_y = [
        reg.sample_usd("jabba_palace", jp_ctx_pos[0] + r * math.cos(a), jp_ctx_pos[2] + r * math.sin(a))[0]
        for r in (20.0, 45.0, 70.0)
        for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)
    ]
    jp_legacy_inst = instancer_summary("placement/jabba_palace.usd", "jabba_palace")
    # v4 Palace seat: (-34582.4, 70.4662956733332, -51519.9), T5j anchor terrain 73.323778..73.324622, low tower buried 4.556 m
    jp_v4_pos = [-34582.4, 70.4662956733332, -51519.9]
    jp_v4_near = near.sample_usd(jp_v4_pos[0], jp_v4_pos[2])
    jp_v4_low_tower_before = [3.4835, 2.678918081, -45.5612]  # minus 4.555993319 m lift from low-tower-seat.usda
    jp_v4_low_tower_after = [3.4835, 7.2349114, -45.5612]
    jp_v4_cam_eye = [round(jp_v4_pos[0] - 95.0, 3), round(73.324 + 14.0, 3), round(jp_v4_pos[2] + 115.0, 3)]
    jp_v4_cam_aim = [round(jp_v4_pos[0] + 10.0, 3), round(73.324 + 18.0, 3), round(jp_v4_pos[2] - 10.0, 3)]

    # 3. MOS ESPA / ANAKIN'S HOME
    me_ctx_anakin = get_pos(ctx, "/World/Context/mos_espa_anakin_home")
    me_scale_pos = get_pos(ctx, "/World/Scale/mos_espa")
    me_cam_eye, me_cam_fwd = get_cam("/World/Cameras/mos_espa")
    me_ground_anakin, _ = reg.sample_usd("mos_espa", me_ctx_anakin[0], me_ctx_anakin[2])
    me_ground_cam, _ = reg.sample_usd("mos_espa", me_cam_eye[0], me_cam_eye[2])
    me_ground_scale, _ = reg.sample_usd("mos_espa", me_scale_pos[0], me_scale_pos[2])
    me_legacy_inst = instancer_summary("placement/mos_espa.usd", "mos_espa")
    # v4 Mos Espa from espa-seats.usda + seats-readback.json
    me_v4_city = espa_proof["moduleRecords"]["EspaCity"]["chartOriginXYZ"]
    me_v4_arena = espa_proof["moduleRecords"]["EspaArena"]["chartOriginXYZ"]
    me_v4_quarters = espa_proof["moduleRecords"]["EspaQuarters"]["chartOriginXYZ"]
    me_v4_anakin_y = float(espa_proof["moduleRecords"]["EspaQuarters"]["heroNativeStation"]["chartY_A"])
    me_v4_anakin_near = near.sample_usd(me_v4_quarters[0], me_v4_quarters[2])
    me_v4_cam_eye = [round(me_v4_quarters[0] + 18.0, 3), round(me_v4_anakin_y + 2.2, 3), round(me_v4_quarters[2] + 20.0, 3)]
    me_v4_cam_aim = [round(me_v4_quarters[0], 3), round(me_v4_anakin_y + 2.5, 3), round(me_v4_quarters[2], 3)]

    # 4. ANCHORHEAD
    ah_legacy_inst = instancer_summary("placement/anchorhead.usd", "anchorhead")
    ah_v4_x, ah_v4_z = v4_usd_xz("anchorhead")
    ah_v4_near = near.sample_usd(ah_v4_x, ah_v4_z)

    # 5. TOSCHE STATION
    ts_legacy_inst = instancer_summary("placement/tosche_station.usd", "tosche_station")
    ts_v4_x, ts_v4_z = v4_usd_xz("tosche_station")
    ts_v4_near = near.sample_usd(ts_v4_x, ts_v4_z)

    # Check exact Anchorhead <-> Tosche v4 spacing
    ah_ts_dist_m = geo.distance_bearing(
        places_json["anchorhead"]["lat"], places_json["anchorhead"]["lon"],
        places_json["tosche_station"]["lat"], places_json["tosche_station"]["lon"], R_M,
    )

    patch = {
        "schema": "tatooine.landmark-grounding-patch.v1",
        "datum": {
            "radiusM": R_M,
            "anchorLatLonDeg": [ANCHOR_LAT, ANCHOR_LON],
            "usdAxes": "+X east, +Y radial up, +Z south (USD Z = -north)",
            "larsRegionTileNorthUpVerified": lars_nu,
            "larsPitCenterReadbackM": round(pit_h_north_up, 4),
            "larsPitLipMedianReadbackM": round(float(np.median(lip_samples)), 4),
            "larsPitMetaFloorLipM": [2.437, 8.457],
        },
        "sourceSha256": {
            "stage/full/v004/context.usda": sha256_file(MASTER / "stage/full/v004/context.usda"),
            "placement/homestead.usd": sha256_file(MASTER / "placement/homestead.usd"),
            "placement/jabba_palace.usd": sha256_file(MASTER / "placement/jabba_palace.usd"),
            "placement/mos_espa.usd": sha256_file(MASTER / "placement/mos_espa.usd"),
            "placement/anchorhead.usd": sha256_file(MASTER / "placement/anchorhead.usd"),
            "placement/tosche_station.usd": sha256_file(MASTER / "placement/tosche_station.usd"),
            "land/work/mgr-land-lars/v002/seat.usda": sha256_file(MASTER / "land/work/mgr-land-lars/v002/seat.usda"),
            "placement/work/mgr-land-palace/v002/low-tower-seat.usda": sha256_file(
                MASTER / "placement/work/mgr-land-palace/v002/low-tower-seat.usda"
            ),
            "landmarks/work/mgr-landmarks/espa/v002/seats-readback.json": sha256_file(
                MASTER / "landmarks/work/mgr-landmarks/espa/v002/seats-readback.json"
            ),
            "planet/places.json": sha256_file(MASTER / "planet/places.json"),
        },
        "landmarks": {
            "lars_homestead": {
                "legacy_v004": {
                    "camera_prim": "/World/Cameras/homestead",
                    "camera_eye_before": [round(v, 6) for v in hs_cam_eye],
                    "terrain_y_at_camera_1m": round(hs_cam_ground_y, 4),
                    "camera_clearance_before_m": round(hs_cam_eye[1] - hs_cam_ground_y, 4),
                    "status": "UNDERGROUND_CAMERA_CONFIRMED",
                    "camera_eye_fixed": hs_cam_fixed_eye,
                    "camera_aim_fixed": hs_cam_fixed_aim,
                    "camera_clearance_after_m": 1.75,
                    "scale_figure_pos_before": [round(v, 4) for v in hs_scale_pos],
                    "terrain_y_at_scale_1m": round(hs_scale_ground_y, 4),
                    "scale_clearance_before_m": round(hs_scale_pos[1] - hs_scale_ground_y, 4),
                    "dome_pos": [round(v, 4) for v in hs_dome],
                    "terrain_y_at_dome_1m": round(hs_dome_ground_y, 4),
                    "dome_minus_terrain_m": round(hs_dome[1] - hs_dome_ground_y, 4),
                    "courtyard_pos": [round(v, 4) for v in hs_court],
                    "terrain_y_at_courtyard_1m": round(hs_court_ground_y, 4),
                },
                "v4_canonical": {
                    "prim": "/World/Landmarks/LarsHomestead",
                    "seat_layer": "land/work/mgr-land-lars/v002/seat.usda",
                    "pivot_xyz_m": lars_v4_pivot,
                    "near_125m_y_m": round(lars_v4_near["h_m"], 4) if lars_v4_near else None,
                    "court_floor_y_m": [117.485322, 117.572302],
                    "parent_cut_faces": lars_proof["parentFaces"],
                    "dome_skirt_minus_terrain_m": lars_proof["courtAndDome"]["domeActualSkirtMinusTerrainM"],
                    "recommended_camera_prim": "/World/Cameras/lars_homestead_v4",
                    "recommended_camera_eye": lars_v4_cam_eye,
                    "recommended_camera_aim": lars_v4_cam_aim,
                    "suppress_legacy": ["/World/Placed/homestead", "/World/Context/homestead"],
                    "notes": "Compose seat.usda + insert.usdc + lars-holes.usda together in regional payload; never double-bend.",
                },
            },
            "jabba_palace": {
                "legacy_v004": {
                    "placement_instancer_pos": [round(v, 6) for v in jp_pi_pos],
                    "context_prim": "/World/Context/palace_bf_jabba_palace",
                    "context_pos_before": [round(v, 6) for v in jp_ctx_pos],
                    "terrain_y_at_ctx_1m": round(jp_ground_at_ctx, 4),
                    "terrain_ring_20_70m_minmax": [round(min(jp_ring_y), 4), round(max(jp_ring_y), 4)],
                    "ctx_minus_center_terrain_m": round(jp_ctx_pos[1] - jp_ground_at_ctx, 4),
                    "ctx_minus_placement_pi_m": round(jp_ctx_pos[1] - jp_pi_pos[1], 4),
                    "ctx_minus_ring_min_m": round(jp_ctx_pos[1] - min(jp_ring_y), 4),
                    "camera_eye_before": [round(v, 6) for v in jp_cam_eye],
                    "terrain_y_at_camera_1m": round(jp_ground_at_cam, 4),
                    "camera_clearance_before_m": round(jp_cam_eye[1] - jp_ground_at_cam, 4),
                    "scale_figure_pos_before": [round(v, 4) for v in jp_scale_pos],
                    "terrain_y_at_scale_1m": round(jp_ground_at_scale, 4),
                    "scale_clearance_before_m": round(jp_scale_pos[1] - jp_ground_at_scale, 4),
                    "legacy_instancer_summary": jp_legacy_inst,
                    "status": "STALE_DUPLICATE_MISMATCH_AND_FLOATING_SKIRT",
                    "skirt_embed_margin_m": 0.035,
                },
                "v4_canonical": {
                    "prim": "/World/Placed/PalaceExteriorV4",
                    "pivot_xyz_m": jp_v4_pos,
                    "near_125m_y_m": round(jp_v4_near["h_m"], 4) if jp_v4_near else None,
                    "t5j_anchor_terrain_m": [73.323778, 73.324622],
                    "low_tower_prim": "/World/Placed/PalaceExteriorV4/Model/Instances/palace_01_tower_mesh",
                    "low_tower_local_y_before_m": round(jp_v4_low_tower_before[1], 6),
                    "low_tower_local_y_after_m": jp_v4_low_tower_after[1],
                    "low_tower_lift_m": 4.555993319,
                    "low_tower_seat_layer": "placement/work/mgr-land-palace/v002/low-tower-seat.usda",
                    "cap_support_loaded": bool(palace_cap),
                    "recommended_camera_prim": "/World/Cameras/jabba_palace_v4",
                    "recommended_camera_eye": jp_v4_cam_eye,
                    "recommended_camera_aim": jp_v4_cam_aim,
                    "suppress_legacy": [
                        "/World/Placed/jabba_palace",
                        "/World/Context/palace_bf_jabba_palace",
                        "/World/Context/palace_inside_bf_jabba_palace_inside",
                    ],
                    "notes": "Keep low-tower-seat.usda (+4.556 m lift) applied once; Keep/HighTower/Lookout footings embed 35 mm per farm-palace/v001/verification.json.",
                },
            },
            "mos_espa_anakin_home": {
                "legacy_v004": {
                    "context_prim": "/World/Context/mos_espa_anakin_home",
                    "context_pos_before": [round(v, 6) for v in me_ctx_anakin],
                    "terrain_y_at_anakin_1m": round(me_ground_anakin, 4),
                    "anakin_minus_terrain_m": round(me_ctx_anakin[1] - me_ground_anakin, 4),
                    "camera_eye_before": [round(v, 6) for v in me_cam_eye],
                    "terrain_y_at_camera_1m": round(me_ground_cam, 4),
                    "camera_clearance_before_m": round(me_cam_eye[1] - me_ground_cam, 4),
                    "scale_figure_pos_before": [round(v, 4) for v in me_scale_pos],
                    "terrain_y_at_scale_1m": round(me_ground_scale, 4),
                    "legacy_instancer_summary": me_legacy_inst,
                    "status": "STALE_LEGACY_PROXY",
                },
                "v4_canonical": {
                    "prim_root": "/World/EspaDiagnostic",
                    "city_origin_xyz_m": me_v4_city,
                    "arena_origin_xyz_m": me_v4_arena,
                    "quarters_origin_xyz_m": me_v4_quarters,
                    "anakin_home_native_y_A_m": me_v4_anakin_y,
                    "anakin_home_threshold_floor_y_m": espa_proof["moduleRecords"]["EspaQuarters"]["heroChartThresholdFloorXYZ"][1],
                    "near_125m_y_at_quarters_m": round(me_v4_anakin_near["h_m"], 4) if me_v4_anakin_near else None,
                    "delta_anakin_y_vs_near_m": round(me_v4_anakin_y - me_v4_anakin_near["h_m"], 4) if me_v4_anakin_near else None,
                    "recommended_camera_prim": "/World/Cameras/mos_espa_anakin_v4",
                    "recommended_camera_eye": me_v4_cam_eye,
                    "recommended_camera_aim": me_v4_cam_aim,
                    "suppress_legacy": ["/World/Placed/mos_espa", "/World/Context/mos_espa_anakin_home"],
                    "notes": "Seats via espa-seats.usda (split A over W001Outliers/inner). Threshold sits +0.080 m above terrain with 0.026-0.134 m clearance.",
                },
            },
            "anchorhead": {
                "legacy_v004": {
                    "legacy_instancer_summary": ah_legacy_inst,
                    "status": "STANDIN_PROXY_CHECK_REQUIRED",
                },
                "v4_canonical": {
                    "lat_lon_deg": [places_json["anchorhead"]["lat"], places_json["anchorhead"]["lon"]],
                    "usd_xz_m": [round(ah_v4_x, 3), round(ah_v4_z, 3)],
                    "near_125m_sample": ah_v4_near,
                    "recommended_skirt_embed_m": 0.05,
                    "suppress_legacy": ["/World/Placed/anchorhead"],
                },
            },
            "tosche_station": {
                "legacy_v004": {
                    "legacy_instancer_summary": ts_legacy_inst,
                    "status": "STANDIN_PROXY_CHECK_REQUIRED",
                },
                "v4_canonical": {
                    "lat_lon_deg": [places_json["tosche_station"]["lat"], places_json["tosche_station"]["lon"]],
                    "usd_xz_m": [round(ts_v4_x, 3), round(ts_v4_z, 3)],
                    "near_125m_sample": ts_v4_near,
                    "distance_from_anchorhead_m": round(ah_ts_dist_m[0], 2),
                    "bearing_from_anchorhead_deg": round(ah_ts_dist_m[1], 2),
                    "recommended_skirt_embed_m": 0.05,
                    "suppress_legacy": ["/World/Placed/tosche_station"],
                },
            },
        },
    }

    patch_path = OUT_DIR / "landmark_grounding_patch.json"
    patch_path.write_text(json.dumps(patch, indent=2), encoding="utf-8")

    # Author clean standalone USDA override layer (zero double-bend, chart metres, Y-up)
    usda_path = OUT_DIR / "grounding_overrides.usda"
    if usda_path.exists():
        usda_path.unlink()
    stage = Usd.Stage.CreateNew(str(usda_path))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.SetDefaultPrim(stage.OverridePrim("/World"))
    stage.GetRootLayer().documentation = (
        "Standalone grounding & camera overrides for Tatooine landmarks (chart metres, +X east +Y up +Z south). "
        "Do NOT compose legacy /World/Context or /World/Placed duplicates alongside v4 canonical seats; "
        "compose over stage/full/v004 (legacy cam fix) or W001 regional payload (v4 seats) — apply sphere bend ONCE."
    )

    world = stage.OverridePrim("/World")

    # Suppress stale legacy duplicates when v4 seats are active
    for sub, names in [
        ("Placed", ["homestead", "jabba_palace", "mos_espa", "anchorhead", "tosche_station"]),
        ("Context", ["homestead", "palace_bf_jabba_palace", "palace_inside_bf_jabba_palace_inside", "mos_espa_anakin_home"]),
    ]:
        parent = stage.OverridePrim(f"/World/{sub}")
        for nm in names:
            p = stage.OverridePrim(f"/World/{sub}/{nm}")
            p.SetActive(False)
            p.SetMetadata("comment", "Suppressed stale legacy stand-in in favor of v4 canonical seat.")

    # v4 Jabba's Palace root + low-tower lift (matches low-tower-seat.usda exactly)
    pal_root = stage.OverridePrim("/World/Placed/PalaceExteriorV4")
    pal_root.SetCustomDataByKey("groundingPlinthMarginM", 0.035)
    pal_xf = UsdGeom.Xformable(pal_root)
    pal_xf.AddTranslateOp(precision=UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(*jp_v4_pos))
    tower_ov = stage.OverridePrim("/World/Placed/PalaceExteriorV4/Model/Instances/palace_01_tower_mesh")
    tower_ov.CreateAttribute("positions", Sdf.ValueTypeNames.Point3fArray).Set([Gf.Vec3f(*jp_v4_low_tower_after)])
    tower_ov.SetMetadata("comment", "Applies +4.555993319 m low-tower lift once (eliminates T5j burial).")

    # v4 Lars Homestead root (exact seat.usda datum)
    lars_root = stage.OverridePrim("/World/Landmarks/LarsHomestead")
    lars_root.SetCustomDataByKey("groundingPlinthMarginM", 0.035)
    UsdGeom.Xformable(lars_root).AddTranslateOp(precision=UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(*lars_v4_pivot))

    # v4 Mos Espa Anakin quarters anchor metadata
    espa_q = stage.OverridePrim("/World/EspaDiagnostic/EspaQuarters")
    espa_q.SetCustomDataByKey("heroChartThresholdFloorY", float(espa_proof["moduleRecords"]["EspaQuarters"]["heroChartThresholdFloorXYZ"][1]))
    espa_q.SetCustomDataByKey("groundingPlinthMarginM", 0.080)

    # Fix legacy /World/Cameras/homestead (underground Y=2.656 -> 1.75 m above 1 m ground) & /World/Scale/homestead
    def define_cam(path: str, eye, aim, fl_mm: float, comment: str, is_over: bool = False):
        prim = stage.OverridePrim(path) if is_over else stage.DefinePrim(path, "Camera")
        cam = UsdGeom.Camera(prim)
        if not is_over:
            cam.CreateFocalLengthAttr(fl_mm)
            cam.CreateHorizontalApertureAttr(36.0)
            cam.CreateVerticalApertureAttr(20.25)
            cam.CreateClippingRangeAttr(Gf.Vec2f(0.1, 400000.0))
        cam.AddTransformOp().Set(look_at_matrix(eye, aim))
        prim.SetMetadata("comment", comment)

    define_cam(
        "/World/Cameras/homestead",
        hs_cam_fixed_eye,
        hs_cam_fixed_aim,
        28.0,
        f"Lifted legacy homestead camera out of terrain: Y {hs_cam_eye[1]:.3f} -> {hs_cam_fixed_eye[1]:.3f} (ground={hs_cam_ground_y:.3f} m).",
        is_over=True,
    )
    hs_sc = stage.OverridePrim("/World/Scale/homestead")
    UsdGeom.Xformable(hs_sc).AddTranslateOp(precision=UsdGeom.XformOp.PrecisionDouble).Set(
        Gf.Vec3d(hs_scale_pos[0], round(hs_scale_ground_y, 4), hs_scale_pos[2])
    )
    hs_sc.SetMetadata("comment", f"Seated scale figure flush onto 1 m terrain ({hs_scale_pos[1]:.3f} -> {hs_scale_ground_y:.3f} m).")

    # Also author v4 hero cameras for Lars, Palace, and Mos Espa Anakin's home
    define_cam("/World/Cameras/lars_homestead_v4", lars_v4_cam_eye, lars_v4_cam_aim, 28.0, "Above-ground v4 Lars homestead camera (chart Y).")
    define_cam("/World/Cameras/jabba_palace_v4", jp_v4_cam_eye, jp_v4_cam_aim, 35.0, "Above-ground v4 Jabba palace exterior establishing camera (chart Y).")
    define_cam("/World/Cameras/mos_espa_anakin_v4", me_v4_cam_eye, me_v4_cam_aim, 28.0, "Above-ground v4 Mos Espa Anakin quarters camera (chart Y).")

    stage.GetRootLayer().Save()

    # Re-open verification
    reopened = Usd.Stage.Open(str(usda_path))
    assert reopened is not None
    assert reopened.GetPrimAtPath("/World/Cameras/homestead").IsValid()
    assert reopened.GetPrimAtPath("/World/Placed/PalaceExteriorV4/Model/Instances/palace_01_tower_mesh").IsValid()
    print(f"WROTE {patch_path} ({patch_path.stat().st_size} B)")
    print(f"WROTE {usda_path} ({usda_path.stat().st_size} B)")
    print(json.dumps({
        "lars_north_up": lars_nu,
        "lars_pit_floor_read": round(pit_h_north_up, 3),
        "lars_cam_eye_before": hs_cam_eye,
        "lars_cam_ground": round(hs_cam_ground_y, 3),
        "lars_cam_clearance_before": round(hs_cam_eye[1] - hs_cam_ground_y, 3),
        "lars_cam_fixed_eye": hs_cam_fixed_eye,
        "palace_ctx_y": jp_ctx_pos[1],
        "palace_pi_y": jp_pi_pos[1],
        "palace_ground_ctx": round(jp_ground_at_ctx, 3),
        "palace_ring_minmax": [round(min(jp_ring_y), 3), round(max(jp_ring_y), 3)],
        "palace_legacy_inst": jp_legacy_inst,
        "anakin_legacy_diff_m": round(me_ctx_anakin[1] - me_ground_anakin, 3),
        "anakin_v4_y_vs_near": round(me_v4_anakin_y - me_v4_anakin_near["h_m"], 3) if me_v4_anakin_near else None,
        "anchorhead_legacy_inst": ah_legacy_inst,
        "tosche_legacy_inst": ts_legacy_inst,
        "ah_ts_dist_m": round(ah_ts_dist_m[0], 2),
    }, indent=2))


if __name__ == "__main__":
    main()
