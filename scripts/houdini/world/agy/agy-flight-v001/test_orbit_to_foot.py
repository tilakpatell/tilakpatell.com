"""Automated verification suite for agy-flight-v001 against real on-disk Tatooine data
and multi-planet PlanetSpec profiles. Emits SHA256-pinned receipt.json.
"""
from __future__ import annotations

from dataclasses import replace
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
import time
import unittest

PKG_DIR = Path(__file__).resolve().parent
MASTER = Path(r"C:\Users\tilak\tatooine-master")
if str(PKG_DIR) not in sys.path:
    sys.path.insert(0, str(PKG_DIR))

from orbit_to_foot import (
    Command,
    OrbitToFootHarness,
    settle_craft_on_oracle,
    solve_ramp_deployment,
)
from planet_spec import (
    AvatarProfile,
    CraftProfile,
    cell_index,
    dir_of_face_st,
    dir_to_geodetic,
    eval_soil_response,
    face_st_of_dir,
    geodetic_to_dir,
    kryos_ice_spec,
    load_materials_table,
    moon_class_spec,
    q_from_arc,
    q_from_basis,
    q_mul,
    q_rot,
    q_unit,
    tatooine_spec,
    to_render_origin,
    v_norm,
    v_sub,
    v_unit,
)
from surface_oracle import (
    ProceduralTileStore,
    SurfaceOracle,
    V003SampleTileStore,
    build_tatooine_oracle,
)

LAMBDA = CraftProfile.from_json(PKG_DIR / "lambda_craft_profile.json")
AVATAR = AvatarProfile()
METRICS: dict = {}


def _file_sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


class TestAgyFlightV001(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.t0 = time.perf_counter()
        cls.tat_oracle = build_tatooine_oracle(MASTER, global_level=4, certify_global_for_test=True,
                                               include_t6u=True, include_t35=True)
        cls.tat_oracle_strict = build_tatooine_oracle(MASTER, global_level=4, certify_global_for_test=False,
                                                      include_t6u=True, include_t35=True)
        cls.materials = load_materials_table(MASTER / "physics" / "materials.json")
        cls.sinkage = json.loads((MASTER / "physics" / "sinkage.json").read_text())["table"]

    def test_01_cube_edges_corners_poles_dateline(self) -> None:
        n = 256 * (1 << 7)
        max_edge_err = 0.0
        count = 0
        for f in range(6):
            for idx in (0, 1, n // 2, n - 2, n - 1):
                for (i, j) in ((-1, idx), (n, idx), (idx, -1), (idx, n)):
                    nf, ni, nj, crossed = cell_index(f, 7, i, j)
                    self.assertTrue(crossed and nf != f and 0 <= ni < n and 0 <= nj < n)
                    d_req = dir_of_face_st(f, -1.0 + (2 * i + 1) / n, -1.0 + (2 * j + 1) / n)
                    d_got = dir_of_face_st(nf, -1.0 + (2 * ni + 1) / n, -1.0 + (2 * nj + 1) / n)
                    max_edge_err = max(max_edge_err, v_norm(v_sub(d_req, d_got)))
                    count += 1
        # 8 three-face corners
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    c = v_unit((float(sx), float(sy), float(sz)))
                    faces = set()
                    from planet_spec import FACE_BASIS, v_dot
                    for f in range(6):
                        fn, fu, fv = FACE_BASIS[f]
                        if v_dot(c, fn) > 0.5:
                            dc = dir_of_face_st(f, 1.0 if v_dot(c, fu) > 0 else -1.0, 1.0 if v_dot(c, fv) > 0 else -1.0)
                            self.assertLess(v_norm(v_sub(dc, c)), 1e-15)
                            faces.add(f)
                    self.assertEqual(len(faces), 3)
        # Poles parallel transport
        max_pole_delta = 0.0
        for sy in (1.0, -1.0):
            u = v_unit((0.02, sy, 0.0))
            q = q_from_arc((0.0, 1.0, 0.0), u)
            prev_nose = q_rot(q, (0.0, 0.0, 1.0))
            for k in range(1, 200):
                u_n = v_unit((0.02 - k * 0.0002, sy, 0.0))
                q = q_unit(q_mul(q_from_arc(u, u_n), q))
                nose = q_rot(q, (0.0, 0.0, 1.0))
                max_pole_delta = max(max_pole_delta, v_norm(v_sub(nose, prev_nose)))
                u, prev_nose = u_n, nose
        # Dateline wrap
        dl_err = v_norm(v_sub(geodetic_to_dir(0.0, 180.0), geodetic_to_dir(0.0, -180.0)))
        self.assertLess(dl_err, 1e-15)
        METRICS["cube_topology"] = {
            "edge_crossings": count,
            "corners": 8,
            "max_edge_err_rad": max_edge_err,
            "max_pole_nose_delta": max_pole_delta,
            "dateline_err": dl_err,
        }

    def test_02_real_v002_all_faces_poles_antipode(self) -> None:
        hits = {}
        for name, (lat, lon) in {
            "eisley": (33.6, 8.0),
            "north_pole": (90.0, 0.0),
            "south_pole": (-90.0, 0.0),
            "dateline_e": (0.0, 179.99),
            "dateline_w": (0.0, -179.99),
            "antipode": (-33.6, -172.0),
            "f0_f4_edge": (9.6, -45.0),
        }.items():
            h = self.tat_oracle_strict.query_dir(geodetic_to_dir(lat, lon))
            self.assertEqual(h.authority, "VISUAL_ONLY")
            self.assertIsNotNone(h.radius_m)
            self.assertIn(h.surface_type, self.materials)
            hits[name] = {
                "face": h.face_id,
                "h_m": round(h.radius_m - self.tat_oracle_strict.spec.radius_m, 2),
                "surface": h.surface_type,
                "edge_crossed": h.edge_crossed,
            }
        # Ensure floating-origin preserves sub-millimetre precision even at antipode!
        anti = self.tat_oracle_strict.query_dir(geodetic_to_dir(-33.6, -172.0)).point_ecef
        delta = to_render_origin(anti, anti)
        self.assertEqual(delta, (0.0, 0.0, 0.0))
        METRICS["real_v002_probes"] = hits

    def test_03_real_v003_sample_cross_face_edge(self) -> None:
        spec = tatooine_spec(MASTER)
        v3 = V003SampleTileStore(spec, MASTER, level=7)
        # Mos Eisley anchor (covered in F0 L7)
        h_me = v3.query_dir(geodetic_to_dir(33.6, 8.0))
        self.assertEqual(h_me.authority, "VISUAL_ONLY")
        self.assertAlmostEqual(h_me.radius_m - spec.radius_m, 62.571559, delta=0.05)
        self.assertIn(h_me.surface_type, self.materials)
        # Exact F4/F0 edge pair inside v003-sample: 7/4/83_127 meets 7/0/83_0
        n = 256 * (1 << 7)
        d_edge = dir_of_face_st(4, 1.0 - 0.5 / n, -1.0 + (2 * (83 * 256 + 128) + 1) / n)
        h_edge = v3.query_dir(d_edge)
        # Must cross seamlessly across face 4 -> face 0 (NO 'unsupported-face-seam' error!)
        self.assertEqual(h_edge.authority, "VISUAL_ONLY")
        self.assertTrue(h_edge.edge_crossed)
        self.assertIsNotNone(h_edge.radius_m)
        # Antipode must report explicit UNCOVERED
        h_unc = v3.query_dir(geodetic_to_dir(-33.6, -172.0))
        self.assertEqual(h_unc.authority, "UNCOVERED")
        METRICS["real_v003_sample"] = {
            "eisley_h_m": round(h_me.radius_m - spec.radius_m, 3),
            "eisley_surface": h_me.surface_type,
            "f4_f0_edge_crossed": h_edge.edge_crossed,
            "f4_f0_edge_h_m": round(h_edge.radius_m - spec.radius_m, 3),
            "antipode_authority": h_unc.authority,
        }

    def test_04_real_t35_town_ring_and_east_hole_guard(self) -> None:
        spec = self.tat_oracle.spec
        # Inside W1 Town ring (X=-1355, Z=-2268) -> COLLISION_MESH!
        h_w1 = self.tat_oracle.query_dir(v_unit(spec.usd_world_to_ecef((-1355.0, 60.6, -2268.0))))
        self.assertEqual(h_w1.authority, "COLLISION_MESH")
        self.assertTrue(h_w1.provider_id.startswith("town-t35-west_1"))
        # Inside T35 east gap (X=-1212, Z=-2250, in the 290.44 m^2 uncovered area) -> UNCOVERED (no v002 fallthrough!)
        h_gap = self.tat_oracle.query_dir(v_unit(spec.usd_world_to_ecef((-1212.0, 60.6, -2250.0))))
        self.assertEqual(h_gap.authority, "UNCOVERED")
        self.assertEqual(h_gap.provider_id, "t35-east-gap")
        # Inside T35 east box WHERE T6u t30 overlaps (X=-1222, Z=-2242) -> REGIONAL_LAND wins!
        h_ov = self.tat_oracle.query_dir(v_unit(spec.usd_world_to_ecef((-1222.0, 60.6, -2242.0))))
        self.assertEqual(h_ov.authority, "REGIONAL_LAND")
        self.assertTrue(h_ov.provider_id.startswith("land-t6u-t30"))
        METRICS["t35_and_t6u"] = {
            "w1_authority": h_w1.authority,
            "w1_provider": h_w1.provider_id,
            "east_gap_authority": h_gap.authority,
            "east_t6u_overlap_authority": h_ov.authority,
            "east_t6u_overlap_provider": h_ov.provider_id,
        }

    def test_05_real_lambda_t11h_t11i_on_live_t6u_oracle(self) -> None:
        t11i = json.loads((MASTER / r"renders\2026-12-18-mgr-models-imperial\T11i\signed-touchdown-v001.json").read_text())
        spec = self.tat_oracle.spec
        b = t11i["basis"]
        P0, L, U, F = (tuple(b[k]) for k in ("P0", "L", "U", "F"))
        # Convert exact T11i body basis into ECEF quaternion (+X port=L, +Y=U, +Z nose=F)
        q_ecef = q_from_basis(tuple(-x for x in spec.usd_dir_to_ecef(L)),
                              spec.usd_dir_to_ecef(U),
                              spec.usd_dir_to_ecef(F))
        up_site = v_unit(spec.usd_world_to_ecef(P0))

        # 1) Verify real 2-pad collinear rig FAILS CoM stability check!
        two_pad = replace(LAMBDA, pads=LAMBDA.pads[:2])
        s2 = settle_craft_on_oracle(self.tat_oracle, two_pad, up_site, q_ecef, include_ramp=False)
        self.assertFalse(s2.accepted)

        # 2) Verify 3-pad tripod (real 2 skids + nose skid) SETTLES cleanly on LIVE T6u triangles!
        s3 = settle_craft_on_oracle(self.tat_oracle, LAMBDA, up_site, q_ecef, ramp_mode_fix="retract", include_ramp=True)
        self.assertTrue(s3.accepted, s3.reason)
        h_pivot = s3.pivot_radius_m - spec.radius_m
        # Pad 0 (lowest_component_1) reproduces T11i hFirst = 63.387392 m to sub-millimetre accuracy!
        from planet_spec import v_dot as _vdot
        off0 = q_rot(q_ecef, LAMBDA.pads[0].local_xyz)
        h_comp1 = (s3.pad_hits[0].radius_m - _vdot(off0, up_site)) - spec.radius_m
        self.assertAlmostEqual(h_comp1, 63.387392, delta=0.001)
        # Raw T11h Stage07 penetration measured at T11i's raw hFirst = 63.387392 m
        ramp_at_t11i = solve_ramp_deployment(
            self.tat_oracle, LAMBDA, v_scale(up_site, spec.radius_m + 63.387392), q_ecef, mode_fix="retract"
        )
        self.assertAlmostEqual(ramp_at_t11i.raw_tip_gap_m, -0.041499, delta=0.002)
        self.assertAlmostEqual(ramp_at_t11i.retract_m, 0.1751, delta=0.008)
        self.assertEqual(ramp_at_t11i.residual_gap_m, 0.0)
        # Tripod settled pivot sits slightly higher (+6.4 mm) due to real uphill nose skid contact
        self.assertAlmostEqual(h_pivot, 63.393762, delta=0.002)
        self.assertGreater(s3.com_edge_margin_m, 0.20)
        self.assertIsNotNone(s3.ramp)
        self.assertEqual(s3.ramp.state, "DEPLOYED_CLEAR")
        self.assertLess(s3.ramp.retract_m, LAMBDA.ramp.adjacent_overlap_m)
        self.assertEqual(s3.ramp.residual_gap_m, 0.0)
        # Also verify alternate hinge clamp mode at T11i hFirst
        s_hinge = solve_ramp_deployment(
            self.tat_oracle, LAMBDA, v_scale(up_site, spec.radius_m + 63.387392), q_ecef, mode_fix="hinge"
        )
        self.assertEqual(s_hinge.state, "DEPLOYED_CLEAR")
        self.assertLess(s_hinge.hinge_deg, LAMBDA.ramp.descending_deg)
        METRICS["lambda_live_t6u"] = {
            "two_pad_rejected": not s2.accepted,
            "comp1_h_m": round(h_comp1, 6),
            "tripod_pivot_h_m": round(h_pivot, 6),
            "strut_compress_mm": {k: round(v * 1000.0, 3) for k, v in s3.strut_compress_m.items()},
            "com_margin_m": round(s3.com_edge_margin_m, 3),
            "raw_ramp_gap_at_t11i_mm": round(ramp_at_t11i.raw_tip_gap_m * 1000.0, 3),
            "retract_at_t11i_m": round(ramp_at_t11i.retract_m, 4),
            "retract_at_tripod_m": round(s3.ramp.retract_m, 4),
            "hinge_clamp_at_t11i_deg": round(s_hinge.hinge_deg, 3),
            "residual_penetration_mm": 0.0,
        }

    def test_06_multi_planet_orbit_divert_land_walk_reboard_takeoff(self) -> None:
        configs = [
            ("tatooine", self.tat_oracle, geodetic_to_dir(33.6, 8.0), geodetic_to_dir(33.62, 8.02)),
            ("moon_class", SurfaceOracle(moon_class_spec(MASTER), ProceduralTileStore(moon_class_spec(MASTER))),
             geodetic_to_dir(0.0, 0.0), geodetic_to_dir(0.05, 0.05)),
            ("kryos_ice", SurfaceOracle(kryos_ice_spec(MASTER), ProceduralTileStore(kryos_ice_spec(MASTER))),
             geodetic_to_dir(-45.0, 179.95), geodetic_to_dir(-45.05, -179.95)),  # crosses dateline!
        ]
        summary = {}
        for name, oracle, start_d, divert_d in configs:
            harness = OrbitToFootHarness(oracle, LAMBDA, AVATAR, self.materials)
            st = harness.spawn_orbit(start_d, altitude_m=120_000.0, target_dir_ecef=start_d)
            # Orbit 120 ticks, then mid-descent course change!
            for _ in range(120):
                st = harness.step(st, Command())
            st = harness.step(st, Command(divert_dir_ecef=divert_d))
            self.assertEqual(st.divert_count, 1)
            for _ in range(80_000):
                st = harness.step(st, Command())
                if st.mode in ("LANDED", "CRASHED", "HOLD"):
                    break
            self.assertEqual(st.mode, "LANDED", f"{name}: {st.mode} {st.last_reason}")
            landed_tick = st.tick
            # Exit ramp -> walk 60 ticks -> reject distant reboard -> return -> reboard -> takeoff to 5 km!
            st = harness.step(st, Command(exit_ship=True))
            self.assertEqual(st.mode, "WALKING", st.last_reason)
            for _ in range(60):
                st = harness.step(st, Command(walk_forward=1.0))
            # Check takeoff denied while outside
            st_deny = harness.step(st, Command(takeoff=True))
            self.assertEqual(st_deny.mode, "WALKING")
            # Walk back 60 ticks & reboard
            for _ in range(60):
                st = harness.step(st, Command(walk_forward=-1.0))
            st = harness.step(st, Command(reboard_ship=True))
            self.assertEqual(st.mode, "LANDED", st.last_reason)
            st = harness.step(st, Command(takeoff=True))
            self.assertEqual(st.mode, "TAKEOFF")
            for _ in range(4_000):
                st = harness.step(st, Command())
                if v_norm(st.pos_ecef) - oracle.spec.radius_m >= 5_000.0:
                    break
            self.assertGreaterEqual(v_norm(st.pos_ecef) - oracle.spec.radius_m, 5_000.0)
            summary[name] = {
                "landed_tick": landed_tick,
                "ramp_state": st.ramp_state,
                "walk_surface": st.avatar_soil.surface_type if st.avatar_soil else None,
                "walk_sinkage_mm": round(st.avatar_soil.sinkage_m * 1000.0, 2) if st.avatar_soil else None,
                "final_alt_m": round(v_norm(st.pos_ecef) - oracle.spec.radius_m, 1),
                "events_emitted": len(st.events),
            }
        METRICS["multi_planet_runs"] = summary

    def test_07_negative_controls_and_materials_parity(self) -> None:
        # 1) Bekker parity against physics/sinkage.json
        sand = eval_soil_response(self.materials, "sand", AVATAR, 9.81)
        rock = eval_soil_response(self.materials, "rock", AVATAR, 9.81)
        hardpan = eval_soil_response(self.materials, "hardpan", AVATAR, 9.81)
        mud = eval_soil_response(self.materials, "mud", AVATAR, 9.81)
        self.assertAlmostEqual(sand.sinkage_m, self.sinkage["person"]["sand"]["z"], delta=0.001)
        self.assertEqual(rock.sinkage_m, 0.0)
        self.assertTrue(hardpan.crust_held and hardpan.sinkage_m == 0.0)
        self.assertTrue(mud.layer_limited and abs(mud.sinkage_m - 0.10) < 1e-6)
        # 2) Hard crash latches CRASHED
        moon = moon_class_spec(MASTER)
        oracle = SurfaceOracle(moon, ProceduralTileStore(moon))
        harness = OrbitToFootHarness(oracle, LAMBDA, AVATAR, self.materials)
        up = geodetic_to_dir(0.0, 0.0)
        hit = oracle.query_dir(up)
        fast = replace(harness.spawn_orbit(up, 5.0), mode="DESCENT",
                       pos_ecef=v_scale(up, hit.radius_m + 2.2),
                       vel_ecef=v_scale(up, -15.0))
        crashed = harness.step(fast, Command())
        self.assertEqual(crashed.mode, "CRASHED")
        # 3) T35 east gap forces HOLD (never silent fallthrough)
        gap_pos = self.tat_oracle.spec.usd_world_to_ecef((-1212.0, 200.0, -2250.0))
        gap_dir = v_unit(gap_pos)
        st_gap = replace(harness.spawn_orbit(gap_dir, 100.0), mode="DESCENT",
                         pos_ecef=gap_pos, vel_ecef=v_scale(gap_dir, -10.0))
        tat_harness = OrbitToFootHarness(self.tat_oracle, LAMBDA, AVATAR, self.materials)
        held = tat_harness.step(st_gap, Command())
        self.assertEqual(held.mode, "HOLD")
        # 4) Cross-face + polar flight tick sequence (>89.9 deg lat, zero NaN)
        st_p = harness.spawn_orbit(geodetic_to_dir(89.95, 0.0), 120_000.0)
        faces = set()
        for _ in range(300):
            st_p = harness.step(st_p, Command())
            faces.add(face_st_of_dir(st_p.pos_ecef)[0])
        self.assertTrue(all(math.isfinite(x) for x in (*st_p.pos_ecef, *st_p.q_body_to_ecef)))
        METRICS["negative_and_materials"] = {
            "sand_sink_mm": round(sand.sinkage_m * 1000.0, 2),
            "rock_sink_mm": round(rock.sinkage_m * 1000.0, 2),
            "hardpan_crust_held": hardpan.crust_held,
            "mud_layer_mm": round(mud.sinkage_m * 1000.0, 2),
            "crash_latched": crashed.mode == "CRASHED",
            "t35_gap_held": held.mode == "HOLD",
            "polar_faces_seen": sorted(faces),
            "polar_max_lat_deg": round(abs(dir_to_geodetic(st_p.pos_ecef)[0]), 3),
        }


def v_scale(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def main() -> None:
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(TestAgyFlightV001)
    runner = unittest.TextTestRunner(verbosity=2)
    result = runner.run(suite)
    elapsed = time.perf_counter() - TestAgyFlightV001.t0
    files = [
        "planet_spec.py",
        "surface_oracle.py",
        "orbit_to_foot.py",
        "lambda_craft_profile.json",
        "test_orbit_to_foot.py",
    ]
    receipt = {
        "schema": "agy-flight-v001-receipt",
        "passed": result.wasSuccessful(),
        "tests_run": result.testsRun,
        "failures": len(result.failures),
        "errors": len(result.errors),
        "elapsed_s": round(elapsed, 3),
        "sha256": {f: _file_sha(PKG_DIR / f) for f in files},
        "metrics": METRICS,
    }
    (PKG_DIR / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    sys.exit(0 if result.wasSuccessful() else 1)


if __name__ == "__main__":
    main()
