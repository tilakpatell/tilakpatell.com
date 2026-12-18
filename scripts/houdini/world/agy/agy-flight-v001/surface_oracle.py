"""Unified float64 ECEF SurfaceOracle across:
  Tier 1: HeroBvhRegistry    (e.g. T35 Town ring meshes + explicit hole cutouts)
  Tier 2: RegionalLandWindow (e.g. T6u Land dual-split registered collar)
  Tier 3: CubeSphereTileStore (real planet/map/v002 L0..L4, v003-sample L6..L7, or procedural)

Fixes:
- Cross-face cube-sphere cell_index() lookup (no 'unsupported-face-seam' rejections).
- Explicit hole/gap guard (T35 east box 290.44 m^2 returns UNCOVERED, NEVER falls through).
- Shared epoch_pin and single surface query + trace_sphere() contract matching flight_contact.py.
- Bounded LRU caches keeping RSS well below 1.5 GiB CPU cap.
"""
from __future__ import annotations

from collections import OrderedDict
from dataclasses import dataclass
from hashlib import sha256
import io
import json
import math
from pathlib import Path
import struct
from typing import Protocol

from planet_spec import (
    PlanetSpec,
    Vec3,
    cell_index,
    dir_of_face_st,
    face_st_of_dir,
    is_near_cube_corner,
    tatooine_spec,
    v_add,
    v_cross,
    v_dot,
    v_norm,
    v_scale,
    v_sub,
    v_unit,
)

TILE_N = 256
EDGE_EPS = 1e-8
V003_META_SHA = "bc0d6edb1b4c3e4e2671cb7d33577d4a698b10ed8b819411e08ccb6a1ec24dcf"
V003_COV_SHA = "bb7c38ac538bae440cf025bdf3671b74419fec9c0fbd502c76570d412d9f073d"
T6U_GEOM_SHA = "13a067d1bb36c110a9eb27244d63a282e77f5a8b2aa5b63ac048a52fffd9e6ae"
T35_RING_SHA = "3f00d4a788af4105189925904c0bc0f7cfb52a9469b4ea238df732ef94a8158f"

# Exact dual-split topologies
T6U_SPLITS = (((0, 1, 2), (0, 2, 3)), ((0, 1, 3), (1, 2, 3)))
T35_SPLITS = (((0, 1, 2), (0, 2, 3)), ((1, 2, 3), (1, 3, 0)))

V002_MASK_NAMES = ("rock", "sand", "salt_crust", "gravel")  # RGBA channels of v002 .m.png


@dataclass(frozen=True)
class SurfaceHit:
    authority: str             # COLLISION_MESH | REGIONAL_LAND | CERTIFIED_TILE | VISUAL_ONLY | UNCOVERED
    radius_m: float | None
    point_ecef: Vec3 | None
    normal_ecef: Vec3 | None
    surface_type: str | None
    provider_id: str
    face_id: int
    edge_crossed: bool = False
    split_gap_m: float = 0.0
    epoch_pin: str = ""
    reason: str = ""

    @property
    def certified(self) -> bool:
        return self.authority in ("COLLISION_MESH", "REGIONAL_LAND", "CERTIFIED_TILE") and self.radius_m is not None


@dataclass(frozen=True)
class TraceResult:
    state: str                 # "clear" | "hit" | "unknown"
    fraction: float = 1.0
    hit: SurfaceHit | None = None
    penetration_m: float = 0.0
    reason: str = ""


class TileStore(Protocol):
    epoch_pin: str

    def query_dir(self, direction_ecef: Vec3) -> SurfaceHit: ...


# ---------------------------------------------------------------------------
# Cube-Sphere Tile Stores (v002 L0..L4, v003-sample L6..L7, Procedural)
# ---------------------------------------------------------------------------
def _read_bytes_pinned(path: Path, expected_sha: str, limit: int) -> bytes:
    with path.open("rb") as f:
        raw = f.read(limit + 1)
    if len(raw) > limit:
        raise ValueError(f"Asset exceeds byte limit: {path}")
    if sha256(raw).hexdigest() != expected_sha:
        raise ValueError(f"SHA256 mismatch: {path}")
    return raw


def _decode_rgba(raw: bytes) -> bytes:
    from PIL import Image

    with Image.open(io.BytesIO(raw), formats=("PNG",)) as img:
        if img.mode != "RGBA" or img.size != (TILE_N, TILE_N):
            raise ValueError("Unexpected PNG format/size")
        return img.tobytes()


def _bilinear_height_and_normal(
    spec: PlanetSpec,
    direction_ecef: Vec3,
    level: int,
    read_cell_h,
) -> tuple[float, Vec3, int, bool, bool]:
    """Cross-face seamless bilinear height + tangent-plane normal in ECEF float64."""
    face, s, t = face_st_of_dir(direction_ecef)
    n = TILE_N * (1 << level)
    fx = (s + 1.0) * 0.5 * n - 0.5
    fy = (t + 1.0) * 0.5 * n - 0.5
    i0, j0 = math.floor(fx), math.floor(fy)
    u, v = fx - i0, fy - j0
    crossed_any = False
    hs = []
    for di, dj in ((0, 0), (1, 0), (0, 1), (1, 1)):
        rf, ri, rj, crossed = cell_index(face, level, i0 + di, j0 + dj, TILE_N)
        crossed_any = crossed_any or crossed
        h = read_cell_h(rf, ri, rj)
        if h is None:
            return None, None, face, crossed_any, False  # type: ignore[return-value]
        hs.append(h)
    w = ((1.0 - u) * (1.0 - v), u * (1.0 - v), (1.0 - u) * v, u * v)
    h_interp = math.fsum(wi * hi for wi, hi in zip(w, hs))
    # Tangent finite-difference normal (singularity-free at poles & face edges)
    d = v_unit(direction_ecef)
    ref = (1.0, 0.0, 0.0) if abs(d[0]) < 0.8 else (0.0, 0.0, 1.0)
    tx = v_unit(v_cross(d, ref))
    ty = v_cross(d, tx)
    r_base = spec.radius_m + h_interp
    d_step = max(1.0, r_base * (math.pi / (2.0 * n)))
    def sample_h_only(u_dir: Vec3) -> float:
        ff, ss, tt = face_st_of_dir(u_dir)
        xx = (ss + 1.0) * 0.5 * n - 0.5
        yy = (tt + 1.0) * 0.5 * n - 0.5
        ii, jj = math.floor(xx), math.floor(yy)
        uu, vv = xx - ii, yy - jj
        vals = []
        for ddi, ddj in ((0, 0), (1, 0), (0, 1), (1, 1)):
            rrf, rri, rrj, _ = cell_index(ff, level, ii + ddi, jj + ddj, TILE_N)
            val = read_cell_h(rrf, rri, rrj)
            vals.append(h_interp if val is None else val)
        return math.fsum(wi * hi for wi, hi in zip(((1 - uu) * (1 - vv), uu * (1 - vv), (1 - uu) * vv, uu * vv), vals))

    eps = d_step / r_base
    dhdx = (sample_h_only(v_unit(v_add(d, v_scale(tx, eps)))) - sample_h_only(v_unit(v_sub(d, v_scale(tx, eps))))) / (2.0 * d_step)
    dhdy = (sample_h_only(v_unit(v_add(d, v_scale(ty, eps)))) - sample_h_only(v_unit(v_sub(d, v_scale(ty, eps))))) / (2.0 * d_step)
    n_ecef = v_unit(v_sub(v_sub(d, v_scale(tx, dhdx)), v_scale(ty, dhdy)))
    near_corner = is_near_cube_corner(face, i0, j0, level, TILE_N, guard_cells=2)
    return h_interp, n_ecef, face, crossed_any, near_corner


def _face_ij(d: Vec3, n: int) -> int:
    return face_st_of_dir(d)[0]


class V002TileStore:
    """Real on-disk Tatooine planet/map/v002 reader (L0..L4 all 6 faces, cross-face seamless)."""

    def __init__(
        self,
        spec: PlanetSpec,
        master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
        level: int = 4,
        max_cache_tiles: int = 64,
        certify_tiles: bool = False,
    ):
        self.spec = spec
        self.level = level
        self.map_dir = master_root / "planet" / "map" / "v002"
        self.meta = json.loads((self.map_dir / "meta.json").read_text(encoding="utf-8-sig"))
        self.h_min = float(self.meta["tiles"]["heightMinM"])
        self.h_step = float(self.meta["tiles"]["heightStepM"])
        self.max_cache_tiles = max_cache_tiles
        self.certify_tiles = certify_tiles
        self._h_cache: OrderedDict[tuple[int, int, int], bytes] = OrderedDict()
        self._m_cache: OrderedDict[tuple[int, int, int], bytes] = OrderedDict()
        self.epoch_pin = f"v002-L{level}"

    def _load_h(self, face: int, ti: int, tj: int) -> bytes | None:
        key = (face, ti, tj)
        if key in self._h_cache:
            self._h_cache.move_to_end(key)
            return self._h_cache[key]
        path = self.map_dir / "tiles" / str(self.level) / str(face) / f"{tj}_{ti}.h.bin"
        if not path.is_file():
            return None
        raw = path.read_bytes()
        if len(raw) != TILE_N * TILE_N * 2:
            raise ValueError(f"Bad v002 height tile size: {path}")
        if len(self._h_cache) >= self.max_cache_tiles:
            self._h_cache.popitem(last=False)
        self._h_cache[key] = raw
        return raw

    def _load_m(self, face: int, ti: int, tj: int) -> bytes | None:
        key = (face, ti, tj)
        if key in self._m_cache:
            self._m_cache.move_to_end(key)
            return self._m_cache[key]
        path = self.map_dir / "tiles" / str(self.level) / str(face) / f"{tj}_{ti}.m.png"
        if not path.is_file():
            return None
        raw = _decode_rgba(path.read_bytes())
        if len(self._m_cache) >= self.max_cache_tiles:
            self._m_cache.popitem(last=False)
        self._m_cache[key] = raw
        return raw

    def _cell_h(self, face: int, i: int, j: int) -> float | None:
        ti, li = divmod(i, TILE_N)
        tj, lj = divmod(j, TILE_N)
        raw = self._load_h(face, ti, tj)
        if raw is None:
            return None
        code = struct.unpack_from("<H", raw, 2 * (lj * TILE_N + li))[0]
        return self.h_min + code * self.h_step

    def _cell_surface(self, face: int, i: int, j: int) -> str:
        ti, li = divmod(i, TILE_N)
        tj, lj = divmod(j, TILE_N)
        raw = self._load_m(face, ti, tj)
        if raw is None:
            return self.spec.default_surface_type
        off = 4 * (lj * TILE_N + li)
        scores = raw[off:off + 4]
        if max(scores) == 0:
            return self.spec.default_surface_type
        return V002_MASK_NAMES[max(range(4), key=scores.__getitem__)]

    def query_dir(self, direction_ecef: Vec3) -> SurfaceHit:
        d = v_unit(direction_ecef)
        h, n_ecef, face, crossed, near_corner = _bilinear_height_and_normal(
            self.spec, d, self.level, self._cell_h
        )
        if h is None:
            return SurfaceHit("UNCOVERED", None, None, None, None, f"v002-L{self.level}-f{face}", face,
                              crossed, 0.0, self.epoch_pin, "tile-missing")
        n = TILE_N * (1 << self.level)
        f0, s0, t0 = face_st_of_dir(d)
        ci = max(0, min(n - 1, math.floor((s0 + 1.0) * 0.5 * n)))
        cj = max(0, min(n - 1, math.floor((t0 + 1.0) * 0.5 * n)))
        surf = self._cell_surface(f0, ci, cj)
        ti, tj = ci // TILE_N, cj // TILE_N
        r = self.spec.radius_m + h
        # Hold 2-cell corner band VISUAL_ONLY unless zero-spread corners are certified
        corner_hold = near_corner and not self.spec.corner_zero_spread_certified
        auth = "CERTIFIED_TILE" if (self.certify_tiles and not corner_hold) else "VISUAL_ONLY"
        reason = "corner-guard" if corner_hold else ""
        return SurfaceHit(auth, r, v_scale(d, r), n_ecef, surf,
                          f"v002-L{self.level}-f{face}-{tj}_{ti}", face, crossed, 0.0, self.epoch_pin, reason)


class V003SampleTileStore:
    """Real SHA256-verified planet/map/v003-sample reader (L7/L6 + cross-face F0/F4 edge!)."""

    def __init__(
        self,
        spec: PlanetSpec,
        master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
        level: int = 7,
        max_cache_tiles: int = 24,
    ):
        self.spec = spec
        self.level = level
        self.map_dir = master_root / "planet" / "map" / "v003-sample"
        self.meta = json.loads(_read_bytes_pinned(self.map_dir / "meta.json", V003_META_SHA, 16384))
        self.records = json.loads(_read_bytes_pinned(self.map_dir / "coverage.json", V003_COV_SHA, 65536))["tiles"]
        self.h_min = float(self.meta["heightMinM"])
        self.h_step = float(self.meta["heightStepM"])
        self.physics_names: list[str] = list(self.meta["physics"])
        self.max_cache_tiles = max_cache_tiles
        self._cache: OrderedDict[str, tuple[bytes, bytes] | None] = OrderedDict()
        self.epoch_pin = f"v003-sample:{V003_META_SHA[:12]}:L{level}"

    def _load_tile(self, key: str) -> tuple[bytes, bytes] | None:
        if key in self._cache:
            self._cache.move_to_end(key)
            return self._cache[key]
        rec = self.records.get(key)
        if rec is None:
            return None
        h_raw = _read_bytes_pinned(self.map_dir / "tiles" / f"{key}.h.bin", rec["sha256"]["h.bin"], TILE_N * TILE_N * 2)
        e_raw = _decode_rgba(
            _read_bytes_pinned(self.map_dir / "tiles" / f"{key}.e.png", rec["sha256"]["e.png"], 512 * 1024)
        )
        if len(self._cache) >= self.max_cache_tiles:
            self._cache.popitem(last=False)
        self._cache[key] = (h_raw, e_raw)
        return self._cache[key]

    def _cell_h(self, face: int, i: int, j: int) -> float | None:
        key = f"{self.level}/{face}/{j // TILE_N}_{i // TILE_N}"
        tile = self._load_tile(key)
        if tile is None:
            return None
        code = struct.unpack_from("<H", tile[0], 2 * ((j % TILE_N) * TILE_N + (i % TILE_N)))[0]
        return self.h_min + code * self.h_step

    def _cell_surface(self, face: int, i: int, j: int) -> str | None:
        key = f"{self.level}/{face}/{j // TILE_N}_{i // TILE_N}"
        tile = self._load_tile(key)
        if tile is None:
            return None
        off = 4 * ((j % TILE_N) * TILE_N + (i % TILE_N)) + 3
        pid = tile[1][off]
        if 1 <= pid <= len(self.physics_names):
            return self.physics_names[pid - 1]
        return None

    def query_dir(self, direction_ecef: Vec3) -> SurfaceHit:
        d = v_unit(direction_ecef)
        h, n_ecef, face, crossed, near_corner = _bilinear_height_and_normal(
            self.spec, d, self.level, self._cell_h
        )
        if h is None:
            return SurfaceHit("UNCOVERED", None, None, None, None, f"v003-L{self.level}-f{face}", face,
                              crossed, 0.0, self.epoch_pin, "tile-uncovered")
        n = TILE_N * (1 << self.level)
        f0, s0, t0 = face_st_of_dir(d)
        ci = max(0, min(n - 1, math.floor((s0 + 1.0) * 0.5 * n)))
        cj = max(0, min(n - 1, math.floor((t0 + 1.0) * 0.5 * n)))
        surf = self._cell_surface(f0, ci, cj) or self.spec.default_surface_type
        ti, tj = ci // TILE_N, cj // TILE_N
        r = self.spec.radius_m + h
        # v003-sample is explicitly visual-only until full L0..L7 bake + zero-spread corners land
        return SurfaceHit("VISUAL_ONLY", r, v_scale(d, r), n_ecef, surf,
                          f"v003-L{self.level}-f{face}-{tj}_{ti}", face, crossed, 0.0, self.epoch_pin,
                          "edge-crossed" if crossed else "sample-visual-only")


class ProceduralTileStore:
    """Planet-agnostic smooth relief store for future/test planets (zero baked files needed)."""

    def __init__(self, spec: PlanetSpec, relief_amp_m: float = 180.0, base_h_m: float = 40.0):
        self.spec = spec
        self.relief_amp_m = relief_amp_m
        self.base_h_m = base_h_m
        self.epoch_pin = f"proc:{spec.planet_id}:v1"

    def _height(self, d: Vec3) -> float:
        return (
            self.base_h_m
            + self.relief_amp_m * 0.55 * math.sin(3.0 * d[0] + 0.4) * math.cos(3.0 * d[2] - 0.2)
            + self.relief_amp_m * 0.25 * d[1] * d[1]
        )

    def query_dir(self, direction_ecef: Vec3) -> SurfaceHit:
        d = v_unit(direction_ecef)
        face, _, _ = face_st_of_dir(d)
        h = self._height(d)
        ref = (1.0, 0.0, 0.0) if abs(d[0]) < 0.8 else (0.0, 0.0, 1.0)
        tx = v_unit(v_cross(d, ref))
        ty = v_cross(d, tx)
        eps = 1.0 / self.spec.radius_m
        dhdx = (self._height(v_unit(v_add(d, v_scale(tx, eps)))) - self._height(v_unit(v_sub(d, v_scale(tx, eps))))) * 0.5
        dhdy = (self._height(v_unit(v_add(d, v_scale(ty, eps)))) - self._height(v_unit(v_sub(d, v_scale(ty, eps))))) * 0.5
        n_ecef = v_unit(v_sub(v_sub(d, v_scale(tx, dhdx)), v_scale(ty, dhdy)))
        surf = "rock" if d[1] > 0.65 else ("salt_crust" if abs(d[0]) > 0.85 else self.spec.default_surface_type)
        r = self.spec.radius_m + h
        return SurfaceHit("CERTIFIED_TILE", r, v_scale(d, r), n_ecef, surf,
                          f"proc-{self.spec.planet_id}-f{face}", face, False, 0.0, self.epoch_pin)


# ---------------------------------------------------------------------------
# Dual-Split Quad Mesh Provider (T6u Land & T35 Town Ring) + Hole Cutouts
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class _Tri:
    face_id: int
    a: Vec3
    b: Vec3
    c: Vec3
    normal: Vec3
    split_idx: int

    def intersect_ray_from_origin(self, ray_dir: Vec3) -> tuple[float, Vec3, Vec3] | None:
        denom = v_dot(self.normal, ray_dir)
        if denom <= 1e-12:
            return None
        dist = v_dot(self.normal, self.a) / denom
        if dist <= 0.0:
            return None
        p = v_scale(ray_dir, dist)
        for s, e in ((self.a, self.b), (self.b, self.c), (self.c, self.a)):
            if v_dot(v_cross(v_sub(e, s), v_sub(p, s)), self.normal) < -EDGE_EPS:
                return None
        return dist, p, self.normal


@dataclass(frozen=True)
class HoleBoxXZ:
    hole_id: str
    x_min: float
    x_max: float
    z_min: float
    z_max: float
    reason: str

    def contains_xz(self, x: float, z: float) -> bool:
        return self.x_min <= x <= self.x_max and self.z_min <= z <= self.z_max


class DualSplitQuadMesh:
    """Registered float64 ECEF quad mesh spatial grid with dual-split parity checks."""

    def __init__(
        self,
        spec: PlanetSpec,
        provider_id: str,
        authority: str,
        surface_type: str,
        quads: list[tuple[int, tuple[Vec3, Vec3, Vec3, Vec3]]],
        splits: tuple[tuple[tuple[int, int, int], tuple[int, int, int]], ...],
        bounds_xz: tuple[float, float, float, float],
        cell_size_m: float = 2.0,
        epoch_pin: str = "",
    ):
        self.spec = spec
        self.provider_id = provider_id
        self.authority = authority
        self.surface_type = surface_type
        self.bounds_xz = bounds_xz
        self.cell_size_m = cell_size_m
        self.epoch_pin = epoch_pin
        self.quad_count = len(quads)
        self._cells: dict[tuple[int, int], list[_Tri]] = {}
        self._r_min = math.inf
        self._r_max = -math.inf
        for fid, usd_pts in quads:
            ecef_pts = tuple(spec.usd_world_to_ecef(p) for p in usd_pts)
            xs = [p[0] for p in usd_pts]
            zs = [p[2] for p in usd_pts]
            for p in ecef_pts:
                r = v_norm(p)
                self._r_min = min(self._r_min, r)
                self._r_max = max(self._r_max, r)
            tris = []
            for s_idx, split in enumerate(splits):
                for ia, ib, ic in split:
                    a, b, c = ecef_pts[ia], ecef_pts[ib], ecef_pts[ic]
                    n = v_cross(v_sub(b, a), v_sub(c, a))
                    if v_norm(n) < 1e-12:
                        continue
                    n = v_unit(n)
                    if v_dot(n, a) < 0.0:
                        n = v_scale(n, -1.0)
                    tris.append(_Tri(fid, a, b, c, n, s_idx))
            ix0 = math.floor(min(xs) / cell_size_m)
            ix1 = math.floor(max(xs) / cell_size_m)
            iz0 = math.floor(min(zs) / cell_size_m)
            iz1 = math.floor(max(zs) / cell_size_m)
            for ix in range(ix0, ix1 + 1):
                for iz in range(iz0, iz1 + 1):
                    self._cells.setdefault((ix, iz), []).extend(tris)

    def _in_bounds_xz(self, d: Vec3) -> tuple[bool, float, float]:
        # Approximate anchor-chart ray projection (exact enough for cell culling within ±10 km)
        east, up, south = self.spec.anchor_basis()
        du = v_dot(d, up)
        if du <= 0.05:
            return False, 0.0, 0.0
        r_mid = 0.5 * (self._r_min + self._r_max) if math.isfinite(self._r_min) else self.spec.radius_m
        t = r_mid / du
        x = v_dot(d, east) * t
        z = v_dot(d, south) * t
        x0, x1, z0, z1 = self.bounds_xz
        return (x0 - 0.5 <= x <= x1 + 0.5 and z0 - 0.5 <= z <= z1 + 0.5), x, z

    def query_dir(self, direction_ecef: Vec3) -> SurfaceHit | None:
        d = v_unit(direction_ecef)
        ok, x, z = self._in_bounds_xz(d)
        if not ok:
            return None
        ix, iz = math.floor(x / self.cell_size_m), math.floor(z / self.cell_size_m)
        best: dict[int, tuple[float, Vec3, Vec3, int]] = {}
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for tri in self._cells.get((ix + dx, iz + dz), ()):
                    hit = tri.intersect_ray_from_origin(d)
                    if hit is None:
                        continue
                    dist, pt, nrm = hit
                    prev = best.get(tri.split_idx)
                    if prev is None or dist > prev[0]:
                        best[tri.split_idx] = (dist, pt, nrm, tri.face_id)
        if not best:
            return None
        # Both splits checked; conservative upper surface for contact/landing
        dists = [v[0] for v in best.values()]
        split_gap = max(dists) - min(dists)
        win_dist, win_pt, win_n, win_face = max(best.values(), key=lambda v: v[0])
        face_id, _, _ = face_st_of_dir(d)
        return SurfaceHit(
            self.authority,
            win_dist,
            win_pt,
            win_n,
            self.surface_type,
            f"{self.provider_id}:f{win_face}",
            face_id,
            False,
            split_gap,
            self.epoch_pin,
        )


def load_t6u_regional_land(
    spec: PlanetSpec,
    master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
    clip_name: str = "ship-clear-collar",
    surface_type: str = "gravel",
) -> DualSplitQuadMesh:
    """Load real Land T6u dual-split registered triangles (native-terrain-t6u-v002.json)."""
    path = master_root / "placement" / "work" / "mgr-land-towns" / "t30-v001" / "native-terrain-t6u-v002.json"
    raw = _read_bytes_pinned(path, T6U_GEOM_SHA, 2_000_000)
    data = json.loads(raw)
    clip = data["clips"][clip_name]
    quads = [(int(r["face"]), tuple(tuple(p) for p in r["worldXYZm"])) for r in clip["faces"]]
    x0, x1, z0, z1 = clip["boundsXZ"]
    return DualSplitQuadMesh(
        spec, f"land-t6u-{clip_name}", "REGIONAL_LAND", surface_type, quads, T6U_SPLITS,
        (float(x0), float(x1), float(z0), float(z1)), cell_size_m=2.0,
        epoch_pin=f"t6u:{T6U_GEOM_SHA[:12]}:{clip_name}",
    )


def load_t35_town_ring(
    spec: PlanetSpec,
    master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
    surface_type: str = "hardpan",
) -> tuple[list[DualSplitQuadMesh], list[HoleBoxXZ]]:
    """Load real Town T35 4-box ring meshes (W1/W2/tie) + explicit east-box UNCOVERED hole mask."""
    path = master_root / "town" / "work" / "mgr-town-T35" / "support-v001" / "town-ring.json"
    raw = _read_bytes_pinned(path, T35_RING_SHA, 2_000_000)
    data = json.loads(raw)
    verts = data["vertices_by_point_id"]
    meshes: list[DualSplitQuadMesh] = []
    holes: list[HoleBoxXZ] = []
    for win_name, win in data["windows"].items():
        (x0, z0), (x1, z1) = win["world_bounds_xz_m"]
        faces = win["faces"]
        if not faces:
            holes.append(HoleBoxXZ(
                f"t35-{win_name}-gap", float(x0), float(x1), float(z0), float(z1),
                "T35 Town ring has 0 faces; requires Land T6x native extraction",
            ))
            continue
        quads = [
            (int(f["face_id"]), tuple(tuple(verts[str(pid)]["world_xyz_m"]) for pid in f["point_ids"]))
            for f in faces
        ]
        meshes.append(DualSplitQuadMesh(
            spec, f"town-t35-{win_name}", "COLLISION_MESH", surface_type, quads, T35_SPLITS,
            (float(x0), float(x1), float(z0), float(z1)), cell_size_m=4.0,
            epoch_pin=f"t35:{T35_RING_SHA[:12]}:{win_name}",
        ))
    return meshes, holes


# ---------------------------------------------------------------------------
# Unified SurfaceOracle
# ---------------------------------------------------------------------------
class SurfaceOracle:
    """Single deterministic query & sphere-sweep oracle shared by view, flight, ramp, and avatar."""

    def __init__(
        self,
        spec: PlanetSpec,
        tile_store: TileStore,
        regional_windows: list[DualSplitQuadMesh] | None = None,
        hero_meshes: list[DualSplitQuadMesh] | None = None,
        holes: list[HoleBoxXZ] | None = None,
    ):
        self.spec = spec
        self.tile_store = tile_store
        self.regional_windows = list(regional_windows or ())
        self.hero_meshes = list(hero_meshes or ())
        self.holes = list(holes or ())
        self.epoch_pin = "|".join(
            [spec.epoch_pin, tile_store.epoch_pin]
            + [m.epoch_pin for m in self.hero_meshes]
            + [w.epoch_pin for w in self.regional_windows]
        )

    def _usd_xz_of_dir(self, d: Vec3) -> tuple[float, float] | None:
        east, up, south = self.spec.anchor_basis()
        du = v_dot(d, up)
        if du <= 0.1:
            return None
        t = self.spec.radius_m / du
        return v_dot(d, east) * t, v_dot(d, south) * t

    def query_dir(self, direction_ecef: Vec3) -> SurfaceHit:
        d = v_unit(direction_ecef)
        # Tier 1: Hero / Town collision meshes (always win!)
        for mesh in self.hero_meshes:
            hit = mesh.query_dir(d)
            if hit is not None:
                return hit
        # Tier 2: Regional Land windows (verified Land polygons override gap cutouts where overlapping!)
        for win in self.regional_windows:
            hit = win.query_dir(d)
            if hit is not None:
                return hit
        # Explicit hole / cut guard: NEVER fall through to coarse globe when a mesh hole exists!
        if self.holes:
            xz = self._usd_xz_of_dir(d)
            if xz is not None:
                for hole in self.holes:
                    if hole.contains_xz(xz[0], xz[1]):
                        return SurfaceHit(
                            "UNCOVERED", None, None, None, None,
                            hole.hole_id, face_st_of_dir(d)[0], False, 0.0, self.epoch_pin, hole.reason,
                        )
        # Tier 3: Cube-Sphere tile store (L0..L7, cross-face seamless)
        return self.tile_store.query_dir(d)

    def trace_sphere(
        self,
        start_ecef: Vec3,
        end_ecef: Vec3,
        radius_m: float,
        *,
        exclude_separating_start: bool = False,
        step_m: float = 0.5,
    ) -> TraceResult:
        """Conservative swept-sphere query compatible with flight_contact.py's Trace contract."""
        delta = v_sub(end_ecef, start_ecef)
        dist = v_norm(delta)
        steps = max(1, math.ceil(dist / max(0.05, step_m)))
        for idx in range(0, steps + 1):
            frac = idx / steps
            center = v_add(start_ecef, v_scale(delta, frac))
            r_c = v_norm(center)
            up = v_scale(center, 1.0 / r_c)
            hit = self.query_dir(up)
            if hit.authority == "UNCOVERED" or hit.radius_m is None or hit.normal_ecef is None:
                return TraceResult("unknown", frac, hit, 0.0, hit.reason or "uncovered")
            if not hit.certified:
                return TraceResult("unknown", frac, hit, 0.0, f"visual-only:{hit.provider_id}")
            clearance = (r_c - radius_m) - hit.radius_m
            if clearance <= 0.0:
                if exclude_separating_start and idx == 0 and clearance >= -1e-4 and v_dot(delta, hit.normal_ecef) > 0.0:
                    continue
                return TraceResult("hit", frac, hit, max(0.0, -clearance), hit.provider_id)
        return TraceResult("clear", 1.0, None, 0.0, "")


def build_tatooine_oracle(
    master_root: Path = Path(r"C:\Users\tilak\tatooine-master"),
    *,
    global_level: int = 4,
    certify_global_for_test: bool = False,
    include_t6u: bool = True,
    include_t35: bool = True,
    surface_g_mps2: float = 8.7,
) -> SurfaceOracle:
    """Convenience builder wiring real local Tatooine v002 + T6u Land + T35 Town ring + east hole."""
    spec = tatooine_spec(master_root, surface_g_mps2=surface_g_mps2)
    tiles = V002TileStore(spec, master_root, level=global_level, certify_tiles=certify_global_for_test)
    regional = []
    if include_t6u:
        regional.append(load_t6u_regional_land(spec, master_root, "ship-clear-collar", "gravel"))
        regional.append(load_t6u_regional_land(spec, master_root, "t30", "gravel"))
    heroes, holes = ([], [])
    if include_t35:
        heroes, holes = load_t35_town_ring(spec, master_root, "hardpan")
    return SurfaceOracle(spec, tiles, regional, heroes, holes)
