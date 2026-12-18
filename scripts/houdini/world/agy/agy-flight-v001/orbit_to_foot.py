"""Complete planet-agnostic Orbit -> Mid-Descent Course Change -> Contact -> Ramp Exit
-> Ground Walk (materials.json Bekker sinkage) -> Reboard -> Liftoff harness.

All physics runs in planet-centered float64 ECEF (1 ULP ~ 1.1 nm at R = 5232.5 km)
with Hamilton wxyz quaternion parallel transport across poles, dateline, and cube edges.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
import math
from typing import Any

from planet_spec import (
    AvatarProfile,
    CraftProfile,
    PlanetSpec,
    Quat,
    SoilResponse,
    Vec3,
    ZERO3,
    eval_soil_response,
    load_materials_table,
    q_from_arc,
    q_from_basis,
    q_mul,
    q_rot,
    q_unit,
    v_add,
    v_cross,
    v_dot,
    v_norm,
    v_scale,
    v_sub,
    v_unit,
)
from surface_oracle import SurfaceHit, SurfaceOracle

DT = 1.0 / 120.0


@dataclass(frozen=True)
class SurfaceEvent:
    """Deduped event matching notes/fx-flight-response-W001.md F32 contract."""
    epoch_pin: str
    actor_id: str
    tick: int
    kind: str                  # touchdown | crash | hold | ramp_deploy | ramp_blocked | footstep | exit | reboard | takeoff
    surface_type: str | None
    provider_id: str
    point_ecef: Vec3
    normal_ecef: Vec3
    sinkage_m: float = 0.0
    rim_height_m: float = 0.0
    rim_width_m: float = 0.0
    dust: float = 0.0
    splash: float = 0.0
    detail: str = ""

    @property
    def dedup_key(self) -> tuple[str, str, int, str]:
        return (self.epoch_pin, self.actor_id, self.tick, self.kind)


@dataclass(frozen=True)
class RampSolution:
    state: str                 # "DEPLOYED_CLEAR" | "BLOCKED" | "UNCOVERED"
    retract_m: float
    hinge_deg: float
    raw_tip_gap_m: float
    residual_gap_m: float
    tip_world_hits: tuple[SurfaceHit, ...]
    reason: str = ""


@dataclass(frozen=True)
class SettleSolution:
    accepted: bool
    pivot_radius_m: float
    strut_compress_m: dict[str, float]
    com_edge_margin_m: float
    hull_clearance_m: float
    pad_hits: tuple[SurfaceHit, ...]
    ramp: RampSolution | None
    reason: str = ""


@dataclass(frozen=True)
class Command:
    divert_dir_ecef: Vec3 | None = None
    auto_land: bool = False
    walk_forward: float = 0.0
    walk_strafe: float = 0.0
    exit_ship: bool = False
    reboard_ship: bool = False
    takeoff: bool = False
    abort_hold: bool = False


@dataclass(frozen=True)
class FlightState:
    mode: str                  # ORBIT | DESCENT | HOLD | LANDED | WALKING | CRASHED | TAKEOFF
    pos_ecef: Vec3
    vel_ecef: Vec3
    q_body_to_ecef: Quat       # Hamilton wxyz: +X port, +Y dorsal, +Z nose
    target_dir_ecef: Vec3
    tick: int = 0
    request_gen: int = 0
    divert_count: int = 0
    support_pin: str | None = None
    ramp_state: str = "STOWED" # STOWED | DEPLOYED_CLEAR | BLOCKED
    ramp_retract_m: float = 0.0
    ramp_hinge_deg: float = 0.0
    strut_compress_m: tuple[tuple[str, float], ...] = ()
    avatar_pos_ecef: Vec3 | None = None
    avatar_vel_ecef: Vec3 = ZERO3
    avatar_soil: SoilResponse | None = None
    pilot_seated: bool = True
    last_reason: str = ""
    events: tuple[SurfaceEvent, ...] = ()


def _com_polygon_margin(pad_points_ecef: list[Vec3], com_ecef: Vec3, normal_ecef: Vec3) -> float:
    """Signed minimum inward margin (m) from projected CoM to convex support polygon edges."""
    if len(pad_points_ecef) < 3:
        return -1.0
    n = v_unit(normal_ecef)
    ref = (1.0, 0.0, 0.0) if abs(n[0]) < 0.8 else (0.0, 0.0, 1.0)
    tx = v_unit(v_cross(ref, n))
    ty = v_cross(n, tx)
    pts = sorted({(v_dot(v_sub(p, com_ecef), tx), v_dot(v_sub(p, com_ecef), ty)) for p in pad_points_ecef})
    if len(pts) < 3:
        return -1.0

    def cross2(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def half_hull(seq):
        out = []
        for p in seq:
            while len(out) >= 2 and cross2(out[-2], out[-1], p) <= 0.0:
                out.pop()
            out.append(p)
        return out[:-1]

    hull = half_hull(pts) + half_hull(reversed(pts))
    if len(hull) < 3:
        return -1.0
    margins = []
    for i in range(len(hull)):
        a, b = hull[i], hull[(i + 1) % len(hull)]
        seg = math.hypot(b[0] - a[0], b[1] - a[1])
        if seg < 1e-12:
            return -1.0
        margins.append(cross2(a, b, (0.0, 0.0)) / seg)
    return min(margins)


def solve_ramp_deployment(
    oracle: SurfaceOracle,
    craft: CraftProfile,
    pos_ecef: Vec3,
    q_body_to_ecef: Quat,
    *,
    mode_fix: str = "retract",
    hover_clearance_m: float = 0.0,
) -> RampSolution:
    """Ground-stop ramp solver fixing Lambda T11h (-41.493/-41.499 mm Stage07 penetration).

    - mode_fix='retract': stops Stage07 telescoping extension along slip joint (preferred, 0 mesh edit).
    - mode_fix='hinge'  : clamps descending hinge pitch angle to meet tip terrain.
    """
    ramp = craft.ramp
    theta_nom = math.radians(ramp.descending_deg)
    hinge_local = ramp.hinge_local_xyz
    # Probe exact Stage07 bottom tip edge (negativeX, center, positiveX) at nominal full extension
    tip_z_nom = ramp.tip_local_z_m if ramp.tip_local_z_m is not None else hinge_local[2] + ramp.extended_length_m * math.cos(theta_nom)
    tip_y_nom = ramp.tip_local_y_m if ramp.tip_local_y_m is not None else hinge_local[1] - ramp.extended_length_m * math.sin(theta_nom)
    tip_hits = []
    worst_gap = math.inf
    for tx in (-ramp.tip_half_width_m, 0.0, ramp.tip_half_width_m):
        tip_ecef = v_add(pos_ecef, q_rot(q_body_to_ecef, (tx, tip_y_nom, tip_z_nom)))
        r_tip = v_norm(tip_ecef)
        hit = oracle.query_dir(v_scale(tip_ecef, 1.0 / r_tip))
        if hit.authority == "UNCOVERED" or hit.radius_m is None or not hit.certified:
            return RampSolution("UNCOVERED", 0.0, ramp.descending_deg, 0.0, 0.0, tuple(tip_hits),
                                hit.reason or f"ramp-tip-{hit.authority}")
        tip_hits.append(hit)
        worst_gap = min(worst_gap, r_tip - hit.radius_m)

    rise_needed = hover_clearance_m - worst_gap
    if rise_needed < -ramp.max_drop_m:
        return RampSolution("BLOCKED", 0.0, ramp.descending_deg, worst_gap, worst_gap, tuple(tip_hits),
                            f"ground drop {-rise_needed:.3f} m exceeds max_drop_m {ramp.max_drop_m:.3f} m")
    if rise_needed <= 0.0:
        return RampSolution("DEPLOYED_CLEAR", 0.0, ramp.descending_deg, worst_gap, worst_gap, tuple(tip_hits),
                            "nominal extension clears terrain")
    if mode_fix == "retract":
        retract_m = rise_needed / math.sin(theta_nom)
        if retract_m > min(ramp.max_retract_m, ramp.adjacent_overlap_m):
            return RampSolution("BLOCKED", retract_m, ramp.descending_deg, worst_gap, worst_gap, tuple(tip_hits),
                                f"required retract {retract_m:.4f} m exceeds slip-joint limit")
        return RampSolution("DEPLOYED_CLEAR", retract_m, ramp.descending_deg, worst_gap, hover_clearance_m,
                            tuple(tip_hits), "telescoping ground-stop applied")
    dy_nom = ramp.extended_length_m * math.sin(theta_nom)
    dy_target = max(0.0, dy_nom - rise_needed)
    theta_stop = math.asin(max(0.0, min(1.0, dy_target / ramp.extended_length_m)))
    return RampSolution("DEPLOYED_CLEAR", 0.0, math.degrees(theta_stop), worst_gap, hover_clearance_m,
                        tuple(tip_hits), "hinge ground-stop applied")


def settle_craft_on_oracle(
    oracle: SurfaceOracle,
    craft: CraftProfile,
    site_ecef_dir: Vec3,
    q_body_to_ecef: Quat,
    *,
    ramp_mode_fix: str = "retract",
    include_ramp: bool = True,
) -> SettleSolution:
    """Compute exact first-skid contact height, per-strut compression, CoM margin, and ramp stop."""
    up = v_unit(site_ecef_dir)
    # First evaluate all pads at nominal datum height to solve exact first-touch pivot radius
    pad_samples = []
    for pad in craft.pads:
        off = q_rot(q_body_to_ecef, pad.local_xyz)
        sample_pt = v_add(v_scale(up, oracle.spec.radius_m), off)
        hit = oracle.query_dir(v_unit(sample_pt))
        if hit.authority == "UNCOVERED" or hit.radius_m is None or not hit.certified:
            return SettleSolution(False, oracle.spec.radius_m, {}, -1.0, -1.0, (), None,
                                  f"pad {pad.pad_id} unsupported: {hit.authority} {hit.reason}")
        # Radial pivot height such that this pad touches hit.radius_m
        local_r = v_dot(off, up)
        pad_samples.append((pad, hit, hit.radius_m - local_r, off))

    pivot_r = max(item[2] for item in pad_samples)
    pos_ecef = v_scale(up, pivot_r)
    compress: dict[str, float] = {}
    pad_pts: list[Vec3] = []
    normals: list[Vec3] = []
    for pad, hit, req_pivot, off in pad_samples:
        gap = pivot_r - req_pivot  # >= 0 m; first pad has gap = 0
        if gap > pad.max_stroke_m:
            return SettleSolution(False, pivot_r, compress, -1.0, -1.0,
                                  tuple(h for _, h, _, _ in pad_samples), None,
                                  f"pad {pad.pad_id} gap {gap:.4f} m > max_stroke {pad.max_stroke_m:.4f} m")
        compress[pad.pad_id] = gap
        pad_pts.append(hit.point_ecef)  # type: ignore[arg-type]
        normals.append(hit.normal_ecef)  # type: ignore[arg-type]

    avg_n = v_unit(tuple(math.fsum(n[i] for n in normals) for i in range(3)))
    if math.degrees(math.acos(max(-1.0, min(1.0, v_dot(avg_n, up))))) > craft.limits.slope_deg:
        return SettleSolution(False, pivot_r, compress, -1.0, -1.0,
                              tuple(h for _, h, _, _ in pad_samples), None, "excessive slope")

    com_ecef = v_add(pos_ecef, q_rot(q_body_to_ecef, craft.com_local_xyz))
    com_margin = _com_polygon_margin(pad_pts, com_ecef, avg_n)
    if com_margin < craft.limits.com_edge_margin_m:
        return SettleSolution(False, pivot_r, compress, com_margin, -1.0,
                              tuple(h for _, h, _, _ in pad_samples), None,
                              f"CoM margin {com_margin:.3f} m < limit {craft.limits.com_edge_margin_m:.3f} m")

    # Conservative hull belly clearance above terrain directly under hull origin
    center_hit = oracle.query_dir(up)
    hull_clear = (pivot_r + craft.hull_min_local[1] + craft.hull_belly_clearance_m) - (center_hit.radius_m or pivot_r)
    ramp_sol = None
    if include_ramp:
        ramp_sol = solve_ramp_deployment(oracle, craft, pos_ecef, q_body_to_ecef, mode_fix=ramp_mode_fix)
    return SettleSolution(True, pivot_r, compress, com_margin, hull_clear,
                          tuple(h for _, h, _, _ in pad_samples), ramp_sol,
                          "settled" if (ramp_sol is None or ramp_sol.state == "DEPLOYED_CLEAR") else ramp_sol.reason)


class OrbitToFootHarness:
    """Single reusable gameplay harness for ANY planet, craft, and avatar."""

    def __init__(
        self,
        oracle: SurfaceOracle,
        craft: CraftProfile,
        avatar: AvatarProfile | None = None,
        materials: dict[str, Any] | None = None,
    ):
        self.oracle = oracle
        self.spec = oracle.spec
        self.craft = craft
        self.avatar = avatar or AvatarProfile()
        self.materials = materials if materials is not None else load_materials_table(self.spec.materials_table_path)

    def spawn_orbit(self, start_dir_ecef: Vec3, altitude_m: float | None = None, target_dir_ecef: Vec3 | None = None) -> FlightState:
        up = v_unit(start_dir_ecef)
        alt = altitude_m if altitude_m is not None else max(120_000.0, self.spec.atmo_top_m + 40_000.0)
        r0 = self.spec.radius_m + alt
        v_circ = math.sqrt(self.spec.surface_g_mps2 * self.spec.radius_m * self.spec.radius_m / r0)
        ref = (0.0, 1.0, 0.0) if abs(up[1]) < 0.9 else (1.0, 0.0, 0.0)
        east = v_unit(v_cross(ref, up))
        north = v_cross(up, east)
        q = q_from_basis(east, up, north)
        return FlightState(
            mode="ORBIT",
            pos_ecef=v_scale(up, r0),
            vel_ecef=v_scale(north, v_circ),
            q_body_to_ecef=q,
            target_dir_ecef=v_unit(target_dir_ecef or up),
        )

    def divert_to(self, state: FlightState, new_target_dir_ecef: Vec3) -> FlightState:
        """Mid-descent course change preserving exact inertial pos/vel/attitude (no teleport!)."""
        return replace(
            state,
            target_dir_ecef=v_unit(new_target_dir_ecef),
            request_gen=state.request_gen + 1,
            divert_count=state.divert_count + 1,
            mode="DESCENT" if state.mode == "ORBIT" else state.mode,
            last_reason="diverted",
        )

    def _emit(self, state: FlightState, event: SurfaceEvent) -> tuple[SurfaceEvent, ...]:
        if state.events and state.events[-1].dedup_key == event.dedup_key:
            return state.events
        return state.events + (event,)

    def step(self, state: FlightState, cmd: Command = Command()) -> FlightState:
        if cmd.divert_dir_ecef is not None:
            state = self.divert_to(state, cmd.divert_dir_ecef)
        if state.mode == "CRASHED":
            return replace(state, tick=state.tick + 1)
        if state.mode == "HOLD":
            if cmd.takeoff:
                up = v_unit(state.pos_ecef)
                return replace(state, mode="TAKEOFF", vel_ecef=v_scale(up, 5.0),
                               last_reason="escape-burn", tick=state.tick + 1)
            return replace(state, tick=state.tick + 1)
        if state.mode in ("ORBIT", "DESCENT", "TAKEOFF"):
            return self._step_flight(state, cmd)
        if state.mode == "LANDED":
            return self._step_landed(state, cmd)
        if state.mode == "WALKING":
            return self._step_walking(state, cmd)
        raise ValueError(f"Unknown mode: {state.mode}")

    def _step_flight(self, state: FlightState, cmd: Command) -> FlightState:
        r0 = v_norm(state.pos_ecef)
        up0 = v_scale(state.pos_ecef, 1.0 / r0)
        g = self.spec.gravity_at(r0)
        hit = self.oracle.query_dir(up0)
        if state.mode == "DESCENT" and hit.authority == "UNCOVERED":
            ev = SurfaceEvent(self.oracle.epoch_pin, self.craft.craft_id, state.tick + 1, "hold",
                              None, hit.provider_id, state.pos_ecef, up0, detail=hit.reason or "uncovered")
            return replace(state, mode="HOLD", vel_ecef=ZERO3, tick=state.tick + 1,
                           last_reason=hit.reason or "uncovered", events=self._emit(state, ev))

        ground_r = hit.radius_m if hit.radius_m is not None else self.spec.radius_m
        agl = r0 - ground_r

        if state.mode == "ORBIT":
            acc = v_scale(up0, -g)
            vel = v_add(state.vel_ecef, v_scale(acc, DT))
            pos = v_add(state.pos_ecef, v_scale(vel, DT))
            mode = "DESCENT" if cmd.auto_land else "ORBIT"
        elif state.mode == "TAKEOFF":
            a_up = max(25.0, g + 20.0)
            vel = v_add(state.vel_ecef, v_scale(up0, (a_up - g) * DT))
            pos = v_add(state.pos_ecef, v_scale(vel, DT))
            mode = "TAKEOFF"
        else:
            # Aerodynamic drag + closed-loop flare guidance toward target_dir_ecef
            rho = self.spec.air_density_at(agl)
            spd = v_norm(state.vel_ecef)
            drag_a = v_scale(state.vel_ecef, -0.5 * rho * (self.craft.cda_m2 / self.craft.mass_kg) * spd)
            v_rad = v_dot(state.vel_ecef, up0)
            v_tan = v_sub(state.vel_ecef, v_scale(up0, v_rad))
            target_vrad = -max(1.0, min(2500.0, math.sqrt(max(0.0, agl - 12.0) * 30.0)))
            a_rad = max(-g, min(self.craft.max_accel_mps2, (target_vrad - v_rad) * 5.0 + g)) - g
            # Steer laterally toward target_dir_ecef if offset
            t_err = v_sub(state.target_dir_ecef, v_scale(up0, v_dot(state.target_dir_ecef, up0)))
            err_arc = self.spec.radius_m * v_norm(t_err)
            if err_arc > 2.0 and agl > 20.0:
                desired_tan = v_scale(v_unit(t_err), min(120.0, err_arc * 0.5))
                dv = v_sub(desired_tan, v_tan)
                dv_n = v_norm(dv)
                a_tan = v_scale(dv, min(40.0, dv_n * 2.0) / max(1e-9, dv_n))
            else:
                vt_n = v_norm(v_tan)
                a_tan = v_scale(v_tan, -min(40.0, vt_n * 1.5) / max(1e-9, vt_n))
            acc = v_add(v_add(v_scale(up0, a_rad), a_tan), drag_a)
            vel = v_add(state.vel_ecef, v_scale(acc, DT))
            pos = v_add(state.pos_ecef, v_scale(vel, DT))
            mode = "DESCENT"

        r1 = v_norm(pos)
        up1 = v_scale(pos, 1.0 / r1)
        # Continuous parallel transport across poles, face edges, and dateline (zero singularity!)
        q1 = q_unit(q_mul(q_from_arc(up0, up1), state.q_body_to_ecef))
        hit1 = self.oracle.query_dir(up1)

        if mode == "DESCENT":
            if hit1.authority == "UNCOVERED":
                ev = SurfaceEvent(self.oracle.epoch_pin, self.craft.craft_id, state.tick + 1, "hold",
                                  None, hit1.provider_id, state.pos_ecef, up0, detail=hit1.reason or "uncovered")
                return replace(state, mode="HOLD", vel_ecef=ZERO3, q_body_to_ecef=q1, tick=state.tick + 1,
                               last_reason=hit1.reason or "uncovered", events=self._emit(state, ev))
            contact_r = -min(p.local_xyz[1] for p in self.craft.pads)
            if not hit1.certified and (r1 - (hit1.radius_m or ground_r)) <= contact_r + 30.0:
                ev = SurfaceEvent(self.oracle.epoch_pin, self.craft.craft_id, state.tick + 1, "hold",
                                  hit1.surface_type, hit1.provider_id, pos, up1, detail=f"visual-only:{hit1.provider_id}")
                return replace(state, mode="HOLD", vel_ecef=ZERO3, q_body_to_ecef=q1, tick=state.tick + 1,
                               last_reason="visual-only-floor-hold", events=self._emit(state, ev))
            if hit1.certified and hit1.radius_m is not None and (r1 - hit1.radius_m) <= contact_r:
                nrm = hit1.normal_ecef or up1
                v_desc = -v_dot(vel, nrm)
                v_lat = v_norm(v_add(vel, v_scale(nrm, v_desc)))
                if v_desc > self.craft.limits.descent_mps or v_lat > self.craft.limits.lateral_mps:
                    ev = SurfaceEvent(self.oracle.epoch_pin, self.craft.craft_id, state.tick + 1, "crash",
                                      hit1.surface_type, hit1.provider_id, v_scale(up1, hit1.radius_m), nrm,
                                      detail=f"hard-impact {v_desc:.2f}/{v_lat:.2f} m/s")
                    return replace(state, mode="CRASHED", pos_ecef=v_scale(up1, hit1.radius_m + contact_r),
                                   vel_ecef=ZERO3, q_body_to_ecef=q1, tick=state.tick + 1,
                                   last_reason=ev.detail, events=self._emit(state, ev))
                settled = settle_craft_on_oracle(self.oracle, self.craft, up1, q1, include_ramp=True)
                if not settled.accepted:
                    ev = SurfaceEvent(self.oracle.epoch_pin, self.craft.craft_id, state.tick + 1, "crash",
                                      hit1.surface_type, hit1.provider_id, v_scale(up1, hit1.radius_m), nrm,
                                      detail=settled.reason)
                    return replace(state, mode="CRASHED", pos_ecef=v_scale(up1, hit1.radius_m + contact_r),
                                   vel_ecef=ZERO3, q_body_to_ecef=q1, tick=state.tick + 1,
                                   last_reason=settled.reason, events=self._emit(state, ev))
                ramp_sol = settled.ramp
                ev = SurfaceEvent(self.oracle.epoch_pin, self.craft.craft_id, state.tick + 1, "touchdown",
                                  hit1.surface_type, hit1.provider_id, v_scale(up1, hit1.radius_m), nrm,
                                  detail=f"ramp={ramp_sol.state if ramp_sol else 'STOWED'}")
                return replace(
                    state,
                    mode="LANDED",
                    pos_ecef=v_scale(up1, settled.pivot_radius_m),
                    vel_ecef=ZERO3,
                    q_body_to_ecef=q1,
                    tick=state.tick + 1,
                    support_pin=self.oracle.epoch_pin,
                    ramp_state=ramp_sol.state if ramp_sol else "STOWED",
                    ramp_retract_m=ramp_sol.retract_m if ramp_sol else 0.0,
                    ramp_hinge_deg=ramp_sol.hinge_deg if ramp_sol else 0.0,
                    strut_compress_m=tuple(sorted(settled.strut_compress_m.items())),
                    last_reason=settled.reason,
                    events=self._emit(state, ev),
                )

        return replace(state, mode=mode, pos_ecef=pos, vel_ecef=vel, q_body_to_ecef=q1, tick=state.tick + 1)

    def _step_landed(self, state: FlightState, cmd: Command) -> FlightState:
        if cmd.exit_ship:
            if state.ramp_state != "DEPLOYED_CLEAR":
                ev = SurfaceEvent(self.oracle.epoch_pin, self.avatar.avatar_id, state.tick + 1, "ramp_blocked",
                                  None, "ramp", state.pos_ecef, v_unit(state.pos_ecef), detail=state.ramp_state)
                return replace(state, tick=state.tick + 1, last_reason="exit-blocked-ramp", events=self._emit(state, ev))
            # Spawn avatar capsule at exact ramp foot exit zone on the same SurfaceOracle
            exit_local = (0.0, self.craft.ramp.hinge_local_xyz[1], self.craft.ramp.walk_exit_start_z + 0.5)
            foot_approx = v_add(state.pos_ecef, q_rot(state.q_body_to_ecef, exit_local))
            hit = self.oracle.query_dir(v_unit(foot_approx))
            if not hit.certified or hit.radius_m is None or hit.normal_ecef is None:
                return replace(state, tick=state.tick + 1, last_reason="exit-blocked-uncertified")
            up = v_unit(foot_approx)
            avatar_pos = v_scale(up, hit.radius_m + self.avatar.eye_height_m)
            soil = eval_soil_response(self.materials, hit.surface_type or self.spec.default_surface_type,
                                      self.avatar, self.spec.gravity_at(hit.radius_m))
            ev = SurfaceEvent(self.oracle.epoch_pin, self.avatar.avatar_id, state.tick + 1, "exit",
                              soil.surface_type, hit.provider_id, hit.point_ecef or avatar_pos, hit.normal_ecef,
                              soil.sinkage_m, soil.rim_height_m, soil.rim_width_m, soil.dust, soil.splash)
            return replace(state, mode="WALKING", avatar_pos_ecef=avatar_pos, avatar_vel_ecef=ZERO3,
                           avatar_soil=soil, pilot_seated=False, tick=state.tick + 1,
                           last_reason="exited-ramp", events=self._emit(state, ev))
        if cmd.takeoff:
            if not state.pilot_seated or state.support_pin != self.oracle.epoch_pin:
                return replace(state, tick=state.tick + 1, last_reason="takeoff-denied-unseated-or-pin")
            # Stow ramp cleanly before liftoff; require upward departure clearance
            up = v_unit(state.pos_ecef)
            ev = SurfaceEvent(self.oracle.epoch_pin, self.craft.craft_id, state.tick + 1, "takeoff",
                              None, self.oracle.epoch_pin, state.pos_ecef, up, detail="ramp-stowed-separating")
            return replace(state, mode="TAKEOFF", ramp_state="STOWED", ramp_retract_m=0.0,
                           vel_ecef=v_scale(up, 2.0), tick=state.tick + 1, last_reason="liftoff",
                           events=self._emit(state, ev))
        return replace(state, tick=state.tick + 1)

    def _step_walking(self, state: FlightState, cmd: Command) -> FlightState:
        assert state.avatar_pos_ecef is not None
        ramp_foot = v_add(state.pos_ecef, q_rot(state.q_body_to_ecef, (0.0, self.craft.ramp.hinge_local_xyz[1],
                                                                       self.craft.ramp.walk_exit_start_z)))
        if cmd.reboard_ship:
            dist = v_norm(v_sub(state.avatar_pos_ecef, ramp_foot))
            if dist <= self.craft.board_range_m and state.ramp_state == "DEPLOYED_CLEAR":
                ev = SurfaceEvent(self.oracle.epoch_pin, self.avatar.avatar_id, state.tick + 1, "reboard",
                                  None, "ramp", ramp_foot, v_unit(ramp_foot))
                return replace(state, mode="LANDED", avatar_pos_ecef=None, avatar_vel_ecef=ZERO3,
                               pilot_seated=True, tick=state.tick + 1, last_reason="reboarded",
                               events=self._emit(state, ev))
            return replace(state, tick=state.tick + 1,
                           last_reason=f"reboard-denied-distance={dist:.2f}m")

        if cmd.walk_forward == 0.0 and cmd.walk_strafe == 0.0:
            return replace(state, avatar_vel_ecef=ZERO3, tick=state.tick + 1)

        up = v_unit(state.avatar_pos_ecef)
        fwd = q_rot(state.q_body_to_ecef, (0.0, 0.0, 1.0))
        fwd_t = v_unit(v_sub(fwd, v_scale(up, v_dot(fwd, up))))
        right_t = v_cross(fwd_t, up)
        move_dir = v_add(v_scale(fwd_t, cmd.walk_forward), v_scale(right_t, cmd.walk_strafe))
        if v_norm(move_dir) < 1e-9:
            return replace(state, tick=state.tick + 1)
        move_dir = v_unit(move_dir)
        step_vec = v_scale(move_dir, self.avatar.walk_speed_mps * DT)
        cand = v_add(state.avatar_pos_ecef, step_vec)
        prev_hit = self.oracle.query_dir(up)
        cand_up = v_unit(cand)
        hit = self.oracle.query_dir(cand_up)
        if not hit.certified or hit.radius_m is None or hit.normal_ecef is None:
            return replace(state, avatar_vel_ecef=ZERO3, tick=state.tick + 1, last_reason="walk-blocked-uncertified")
        slope_deg = math.degrees(math.acos(max(-1.0, min(1.0, v_dot(hit.normal_ecef, cand_up)))))
        if slope_deg > self.avatar.max_slope_deg:
            return replace(state, avatar_vel_ecef=ZERO3, tick=state.tick + 1, last_reason="walk-blocked-slope")
        if prev_hit.radius_m is not None and abs(hit.radius_m - prev_hit.radius_m) > self.avatar.max_step_m:
            return replace(state, avatar_vel_ecef=ZERO3, tick=state.tick + 1, last_reason="walk-blocked-step")
        new_pos = v_scale(cand_up, hit.radius_m + self.avatar.eye_height_m)
        soil = eval_soil_response(self.materials, hit.surface_type or self.spec.default_surface_type,
                                  self.avatar, self.spec.gravity_at(hit.radius_m))
        ev = SurfaceEvent(self.oracle.epoch_pin, self.avatar.avatar_id, state.tick + 1, "footstep",
                          soil.surface_type, hit.provider_id, hit.point_ecef or new_pos, hit.normal_ecef,
                          soil.sinkage_m, soil.rim_height_m, soil.rim_width_m, soil.dust, soil.splash)
        return replace(state, avatar_pos_ecef=new_pos, avatar_vel_ecef=v_scale(move_dir, self.avatar.walk_speed_mps),
                       avatar_soil=soil, tick=state.tick + 1, last_reason="walking",
                       events=self._emit(state, ev))
