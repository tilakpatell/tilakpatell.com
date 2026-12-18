"""Planet-agnostic specifications, EAC cube-sphere math, ECEF float64 transforms,
quaternion parallel transport, and Bekker soil response (stdlib only).

Matches:
- src/astra/planet/cubeface.js & scripts/houdini/world/planet/cube.py (EAC faces 0..5)
- physics/materials.json & physics/sinkage.json (Bekker + Mohr-Coulomb + emit params)
- renders/2026-12-18-scene-W001/gameplay-flight-v001/flight_motion.py (Hamilton wxyz)
"""
from __future__ import annotations

from dataclasses import dataclass
import json
import math
from pathlib import Path
from typing import Any

Vec3 = tuple[float, float, float]
Quat = tuple[float, float, float, float]  # Hamilton (w, x, y, z), body -> ECEF

IDENTITY_QUAT: Quat = (1.0, 0.0, 0.0, 0.0)
ZERO3: Vec3 = (0.0, 0.0, 0.0)

# Exact EAC cube-sphere basis (n, u, v), u x v = n, matching cubeface.js & cube.py:
#   +Y north, lon 0 deg = +X, lon 90 deg E = -Z
FACE_BASIS: tuple[tuple[Vec3, Vec3, Vec3], ...] = (
    ((1.0, 0.0, 0.0), (0.0, 0.0, -1.0), (0.0, 1.0, 0.0)),   # 0 +X
    ((-1.0, 0.0, 0.0), (0.0, 0.0, 1.0), (0.0, 1.0, 0.0)),   # 1 -X
    ((0.0, 1.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, -1.0)),   # 2 +Y
    ((0.0, -1.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)),   # 3 -Y
    ((0.0, 0.0, 1.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),    # 4 +Z
    ((0.0, 0.0, -1.0), (-1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),  # 5 -Z
)

# ---------------------------------------------------------------------------
# Vector & Quaternion Helpers (float64)
# ---------------------------------------------------------------------------
def v_add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_scale(a: Vec3, s: float) -> Vec3:
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a: Vec3, b: Vec3) -> float:
    return math.fsum((a[0] * b[0], a[1] * b[1], a[2] * b[2]))


def v_cross(a: Vec3, b: Vec3) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_norm(a: Vec3) -> float:
    return math.hypot(a[0], a[1], a[2])


def v_unit(a: Vec3) -> Vec3:
    n = v_norm(a)
    if n == 0.0 or not math.isfinite(n):
        raise ValueError("Cannot normalize zero or nonfinite vector")
    return (a[0] / n, a[1] / n, a[2] / n)


def q_mul(a: Quat, b: Quat) -> Quat:
    w, x, y, z = a
    t, u, v, s = b
    return (
        w * t - x * u - y * v - z * s,
        w * u + x * t + y * s - z * v,
        w * v - x * s + y * t + z * u,
        w * s + x * v - y * u + z * t,
    )


def q_unit(q: Quat) -> Quat:
    n = math.hypot(*q)
    if n == 0.0 or not math.isfinite(n):
        raise ValueError("Cannot normalize degenerate quaternion")
    return (q[0] / n, q[1] / n, q[2] / n, q[3] / n)


def q_conj(q: Quat) -> Quat:
    return (q[0], -q[1], -q[2], -q[3])


def q_rot(q: Quat, v: Vec3) -> Vec3:
    qv = (q[1], q[2], q[3])
    t = v_scale(v_cross(qv, v), 2.0)
    return v_add(v_add(v, v_scale(t, q[0])), v_cross(qv, t))


def q_from_axis_angle(axis: Vec3, angle_rad: float) -> Quat:
    ax = v_unit(axis)
    h = 0.5 * angle_rad
    s = math.sin(h)
    return (math.cos(h), ax[0] * s, ax[1] * s, ax[2] * s)


def q_from_arc(u0: Vec3, u1: Vec3) -> Quat:
    """Minimal-arc rotation taking unit vector u0 to u1 (parallel transport, no pole singularity)."""
    a, b = v_unit(u0), v_unit(u1)
    c = v_dot(a, b)
    if c < -0.999999999:
        ref = (1.0, 0.0, 0.0) if abs(a[0]) < 0.9 else (0.0, 1.0, 0.0)
        axis = v_unit(v_cross(a, ref))
        return (0.0, axis[0], axis[1], axis[2])
    ax = v_cross(a, b)
    return q_unit((1.0 + c, ax[0], ax[1], ax[2]))


def q_from_basis(right_minus_x: Vec3, up_y: Vec3, nose_z: Vec3) -> Quat:
    """Build active body->ECEF quaternion where native +X=port (-right), +Y=up, +Z=nose."""
    # Columns of rotation matrix R = [port(+X), up(+Y), nose(+Z)]
    px, py, pz = v_unit(v_scale(right_minus_x, -1.0))
    ux, uy, uz = v_unit(up_y)
    nx, ny, nz = v_unit(nose_z)
    m00, m01, m02 = px, ux, nx
    m10, m11, m12 = py, uy, ny
    m20, m21, m22 = pz, uz, nz
    tr = m00 + m11 + m22
    if tr > 0.0:
        s = math.sqrt(tr + 1.0) * 2.0
        return q_unit((0.25 * s, (m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s))
    if m00 > m11 and m00 > m22:
        s = math.sqrt(1.0 + m00 - m11 - m22) * 2.0
        return q_unit(((m21 - m12) / s, 0.25 * s, (m01 + m10) / s, (m02 + m20) / s))
    if m11 > m22:
        s = math.sqrt(1.0 + m11 - m00 - m22) * 2.0
        return q_unit(((m02 - m20) / s, (m01 + m10) / s, 0.25 * s, (m12 + m21) / s))
    s = math.sqrt(1.0 + m22 - m00 - m11) * 2.0
    return q_unit(((m10 - m01) / s, (m02 + m20) / s, (m12 + m21) / s, 0.25 * s))


def to_render_origin(point_ecef: Vec3, origin_ecef: Vec3) -> Vec3:
    """Floating-origin subtraction strictly at render submission boundary."""
    return v_sub(point_ecef, origin_ecef)


# ---------------------------------------------------------------------------
# EAC Cube-Sphere Mapping (seamless across all 6 faces, 12 edges, 8 corners)
# ---------------------------------------------------------------------------
def dir_of_face_st(face: int, s: float, t: float) -> Vec3:
    n, u, v = FACE_BASIS[face]
    a = math.tan(s * math.pi * 0.25)
    b = math.tan(t * math.pi * 0.25)
    return v_unit((
        n[0] + a * u[0] + b * v[0],
        n[1] + a * u[1] + b * v[1],
        n[2] + a * u[2] + b * v[2],
    ))


def face_st_of_dir(direction: Vec3) -> tuple[int, float, float]:
    d = v_unit(direction)
    x, y, z = d
    ax, ay, az = abs(x), abs(y), abs(z)
    if ax >= ay and ax >= az:
        face = 0 if x >= 0.0 else 1
    elif ay >= az:
        face = 2 if y >= 0.0 else 3
    else:
        face = 4 if z >= 0.0 else 5
    n, u, v = FACE_BASIS[face]
    dn = v_dot(d, n)
    s = math.atan(v_dot(d, u) / dn) * (4.0 / math.pi)
    t = math.atan(v_dot(d, v) / dn) * (4.0 / math.pi)
    return face, s, t


def cell_index(face: int, level: int, i: int, j: int, tile_size: int = 256) -> tuple[int, int, int, bool]:
    """Resolve cell (i, j) seamlessly across cube-face edges and 3-face corners.

    Returns (resolved_face, resolved_i, resolved_j, crossed_edge).
    """
    n = tile_size * (1 << level)
    if 0 <= i < n and 0 <= j < n:
        return face, i, j, False
    s = -1.0 + (2.0 * i + 1.0) / n
    t = -1.0 + (2.0 * j + 1.0) / n
    d = dir_of_face_st(face, s, t)
    nf, ns, nt = face_st_of_dir(d)
    ni = max(0, min(n - 1, math.floor((ns + 1.0) * 0.5 * n)))
    nj = max(0, min(n - 1, math.floor((nt + 1.0) * 0.5 * n)))
    return nf, ni, nj, True


def is_near_cube_corner(face: int, i0: int, j0: int, level: int, tile_size: int = 256, guard_cells: int = 2) -> bool:
    """True if (i0, j0) is within `guard_cells` of any of the 4 face corners."""
    n = tile_size * (1 << level)
    near_i = i0 < guard_cells or i0 >= n - 1 - guard_cells
    near_j = j0 < guard_cells or j0 >= n - 1 - guard_cells
    return near_i and near_j


def geodetic_to_dir(lat_deg: float, lon_deg: float) -> Vec3:
    if not (math.isfinite(lat_deg) and -90.0 <= lat_deg <= 90.0 and math.isfinite(lon_deg)):
        raise ValueError("Latitude must be in [-90, 90] and coordinates finite")
    wrapped = math.remainder(lon_deg, 360.0)
    if wrapped == 180.0:
        wrapped = -180.0
    if abs(lat_deg) == 90.0:
        wrapped = 0.0
    lat, lon = math.radians(lat_deg), math.radians(wrapped)
    c = math.cos(lat)
    return (c * math.cos(lon), math.sin(lat), -c * math.sin(lon))


def dir_to_geodetic(direction: Vec3) -> tuple[float, float]:
    x, y, z = v_unit(direction)
    lat = math.degrees(math.asin(max(-1.0, min(1.0, y))))
    lon = math.degrees(math.atan2(-z, x))
    return lat, lon


# ---------------------------------------------------------------------------
# Planet / Craft / Avatar Specifications
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class PlanetSpec:
    planet_id: str
    radius_m: float
    surface_g_mps2: float
    atmo_scale_height_m: float = 0.0
    atmo_top_m: float = 0.0
    atmo_rho0_kg_m3: float = 0.0
    chart_anchor_lat_deg: float = 0.0
    chart_anchor_lon_deg: float = 0.0
    default_surface_type: str = "sand"
    materials_table_path: str = ""
    epoch_pin: str = "unpinned"
    corner_zero_spread_certified: bool = False

    def gravity_at(self, radius_m: float) -> float:
        return self.surface_g_mps2 * (self.radius_m / radius_m) ** 2

    def air_density_at(self, agl_m: float) -> float:
        if self.atmo_scale_height_m <= 0.0 or self.atmo_rho0_kg_m3 <= 0.0:
            return 0.0
        if self.atmo_top_m > 0.0 and agl_m > self.atmo_top_m:
            return 0.0
        return self.atmo_rho0_kg_m3 * math.exp(-max(0.0, agl_m) / self.atmo_scale_height_m)

    def anchor_basis(self) -> tuple[Vec3, Vec3, Vec3]:
        """Return (east, up, south) unit ECEF vectors at the chart anchor (USD +X/+Y/+Z)."""
        up = geodetic_to_dir(self.chart_anchor_lat_deg, self.chart_anchor_lon_deg)
        east = geodetic_to_dir(0.0, self.chart_anchor_lon_deg + 90.0)
        north = v_cross(up, east)
        south = v_scale(north, -1.0)
        return east, up, south

    def usd_world_to_ecef(self, usd_xyz: Vec3) -> Vec3:
        """Convert registered USD stage XYZ (center=(0,-R,0), E/+X, U/+Y, S/+Z) to ECEF float64.

        Does NOT re-bend vertices: preserves exact bent geometry (e.g. T6u / T35) to ~1e-9 m.
        """
        east, up, south = self.anchor_basis()
        cx, cy, cz = usd_xyz[0], usd_xyz[1] + self.radius_m, usd_xyz[2]
        return (
            cx * east[0] + cy * up[0] + cz * south[0],
            cx * east[1] + cy * up[1] + cz * south[1],
            cx * east[2] + cy * up[2] + cz * south[2],
        )

    def ecef_to_usd_world(self, ecef_xyz: Vec3) -> Vec3:
        east, up, south = self.anchor_basis()
        return (v_dot(ecef_xyz, east), v_dot(ecef_xyz, up) - self.radius_m, v_dot(ecef_xyz, south))

    def chart_to_ecef(self, east_m: float, north_m: float, height_m: float) -> Vec3:
        """Convert catalog AEQD (east, TRUE NORTH, height) to ECEF float64 (single flip boundary)."""
        east, up, south = self.anchor_basis()
        north = v_scale(south, -1.0)
        dist = math.hypot(east_m, north_m)
        r = self.radius_m + height_m
        if dist == 0.0:
            return v_scale(up, r)
        ang = dist / self.radius_m
        sa_d = math.sin(ang) / dist
        ca = math.cos(ang)
        d = (
            ca * up[0] + sa_d * (east_m * east[0] + north_m * north[0]),
            ca * up[1] + sa_d * (east_m * east[1] + north_m * north[1]),
            ca * up[2] + sa_d * (east_m * east[2] + north_m * north[2]),
        )
        return v_scale(d, r)

    def ecef_to_usd_dir(self, ecef_dir: Vec3) -> Vec3:
        east, up, south = self.anchor_basis()
        return (v_dot(ecef_dir, east), v_dot(ecef_dir, up), v_dot(ecef_dir, south))

    def usd_dir_to_ecef(self, usd_dir: Vec3) -> Vec3:
        east, up, south = self.anchor_basis()
        x, y, z = usd_dir
        return (
            x * east[0] + y * up[0] + z * south[0],
            x * east[1] + y * up[1] + z * south[1],
            x * east[2] + y * up[2] + z * south[2],
        )

    @classmethod
    def from_json(cls, path: Path) -> "PlanetSpec":
        data = json.loads(path.read_text(encoding="utf-8"))
        return cls(**data)


def tatooine_spec(
    master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
    surface_g_mps2: float = 8.7,
    epoch_pin: str = "tatooine-v002+v003-sample+t6u+t35",
) -> PlanetSpec:
    """Default Tatooine spec. Pass surface_g_mps2=9.81 to match flight_motion.py placeholder."""
    return PlanetSpec(
        planet_id="tatooine",
        radius_m=5_232_500.0,
        surface_g_mps2=surface_g_mps2,
        atmo_scale_height_m=8_000.0,
        atmo_top_m=80_000.0,
        atmo_rho0_kg_m3=1.2,
        chart_anchor_lat_deg=33.6,
        chart_anchor_lon_deg=8.0,
        default_surface_type="sand",
        materials_table_path=str(master_root / "physics" / "materials.json"),
        epoch_pin=epoch_pin,
        corner_zero_spread_certified=False,
    )


def moon_class_spec(
    master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
) -> PlanetSpec:
    return PlanetSpec(
        planet_id="moon_class",
        radius_m=1_737_400.0,
        surface_g_mps2=1.62,
        atmo_scale_height_m=0.0,
        atmo_top_m=0.0,
        atmo_rho0_kg_m3=0.0,
        chart_anchor_lat_deg=0.0,
        chart_anchor_lon_deg=0.0,
        default_surface_type="rock",
        materials_table_path=str(master_root / "physics" / "materials.json"),
        epoch_pin="moon-class-proc-v001",
        corner_zero_spread_certified=True,
    )


def kryos_ice_spec(
    master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
) -> PlanetSpec:
    return PlanetSpec(
        planet_id="kryos_ice",
        radius_m=3_800_000.0,
        surface_g_mps2=6.4,
        atmo_scale_height_m=11_000.0,
        atmo_top_m=95_000.0,
        atmo_rho0_kg_m3=0.85,
        chart_anchor_lat_deg=-45.0,
        chart_anchor_lon_deg=179.5,
        default_surface_type="salt_crust",
        materials_table_path=str(master_root / "physics" / "materials.json"),
        epoch_pin="kryos-ice-proc-v001",
        corner_zero_spread_certified=True,
    )


@dataclass(frozen=True)
class PadSpec:
    pad_id: str
    local_xyz: Vec3
    radius_m: float
    max_stroke_m: float
    verified_mesh: bool


@dataclass(frozen=True)
class RampSpec:
    hinge_local_xyz: Vec3
    extended_length_m: float
    adjacent_overlap_m: float
    descending_deg: float
    tip_half_width_m: float
    max_retract_m: float
    max_drop_m: float
    walk_exit_start_z: float
    walk_exit_end_z: float
    walk_exit_half_width_m: float
    tip_local_y_m: float | None = None
    tip_local_z_m: float | None = None


@dataclass(frozen=True)
class LandingLimits:
    descent_mps: float
    lateral_mps: float
    slope_deg: float
    attitude_deg: float
    com_edge_margin_m: float
    contact_accuracy_m: float


@dataclass(frozen=True)
class CraftProfile:
    craft_id: str
    profile_pin: str
    mass_kg: float
    cda_m2: float
    com_local_xyz: Vec3
    hull_min_local: Vec3
    hull_max_local: Vec3
    hull_belly_clearance_m: float
    pads: tuple[PadSpec, ...]
    ramp: RampSpec
    limits: LandingLimits
    board_range_m: float = 3.4
    up_accel_mps2: float = 24.0
    max_accel_mps2: float = 90.0

    @classmethod
    def from_json(cls, path: Path) -> "CraftProfile":
        d = json.loads(path.read_text(encoding="utf-8"))
        return cls(
            craft_id=d["craft_id"],
            profile_pin=d["profile_pin"],
            mass_kg=float(d["mass_kg"]),
            cda_m2=float(d["cda_m2"]),
            com_local_xyz=tuple(d["com_local_xyz"]),
            hull_min_local=tuple(d["hull_min_local"]),
            hull_max_local=tuple(d["hull_max_local"]),
            hull_belly_clearance_m=float(d["hull_belly_clearance_m"]),
            pads=tuple(
                PadSpec(p["id"], tuple(p["local_xyz"]), float(p["radius_m"]),
                        float(p["max_stroke_m"]), bool(p["verified_mesh"]))
                for p in d["pads"]
            ),
            ramp=RampSpec(**{k: tuple(v) if isinstance(v, list) else float(v)
                             for k, v in d["ramp"].items()}),
            limits=LandingLimits(**d["limits"]),
            board_range_m=float(d.get("board_range_m", 3.4)),
            up_accel_mps2=float(d.get("up_accel_mps2", 24.0)),
            max_accel_mps2=float(d.get("max_accel_mps2", 90.0)),
        )


@dataclass(frozen=True)
class AvatarProfile:
    avatar_id: str = "person"
    radius_m: float = 0.35
    height_m: float = 1.80
    eye_height_m: float = 1.70
    mass_kg: float = 80.0
    contact_area_m2: float = 0.020
    contact_width_b_m: float = 0.09
    peak_load_factor: float = 1.2
    max_slope_deg: float = 28.0
    max_step_m: float = 0.32
    walk_speed_mps: float = 3.4


# ---------------------------------------------------------------------------
# Physical Soil Response (physics/materials.json + Bekker pressure-sinkage)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class SoilResponse:
    surface_type: str
    pressure_kpa: float
    sinkage_m: float
    rim_height_m: float
    rim_width_m: float
    friction: float
    restitution: float
    rolling: float
    dust: float
    splash: float
    crust_held: bool
    layer_limited: bool


def load_materials_table(path: str | Path) -> dict[str, Any]:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    return raw["materials"]


def eval_soil_response(
    materials: dict[str, Any],
    surface_type: str,
    avatar: AvatarProfile,
    gravity_mps2: float = 9.81,
    max_sink_m: float = 0.5,
) -> SoilResponse:
    """Closed-form Bekker pressure-sinkage matching physics/materials.json & sinkage.json."""
    st = surface_type if surface_type in materials else "sand"
    mat = materials[st]
    load_kpa = (avatar.mass_kg * gravity_mps2 * avatar.peak_load_factor) / (avatar.contact_area_m2 * 1000.0)
    rigid = mat["rigid"]
    emit = mat["emit"]
    bk = mat.get("bekker")
    crust = mat.get("crust")
    if bk is None:
        return SoilResponse(st, load_kpa, 0.0, 0.0, 0.0, rigid["friction"], rigid["restitution"],
                            rigid["rolling"], emit["dust"], emit["splash"], False, False)
    if crust and load_kpa < crust["breakKPa"]:
        return SoilResponse(st, load_kpa, 0.0, 0.0, 0.0, rigid["friction"], rigid["restitution"],
                            rigid["rolling"], emit["dust"], emit["splash"], True, False)
    z = (load_kpa / (bk["kc"] / avatar.contact_width_b_m + bk["kphi"])) ** (1.0 / bk["n"])
    layer_limited = False
    if "layerDepthM" in mat and z > mat["layerDepthM"]:
        z = mat["layerDepthM"]
        layer_limited = True
    z = min(z, max_sink_m)
    rim_w = mat["rimWidthOverSink"] * z if z > 0.0 else 0.0
    # Match perimeter estimate using circular-equivalent contact footprint
    perim = 2.0 * math.sqrt(math.pi * avatar.contact_area_m2)
    rim_h = (mat["displace"] * z * avatar.contact_area_m2) / (perim * rim_w) if rim_w > 0.0 else 0.0
    return SoilResponse(
        st, load_kpa, z, rim_h, rim_w,
        rigid["friction"], rigid["restitution"], rigid["rolling"],
        emit["dust"], emit["splash"], False, layer_limited,
    )
