"""Focused geometry and guard tests for the W001 trooper transfer."""

from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock

import numpy as np

from check_contacts import GroundTriangles, world_points
from w001_trooper_action import (
    FORWARD, Terrain, foot_offset, knee_target, progress, publish, station_matrix,
    swept_extents, verify_pins,
)


class TrooperActionTest(TestCase):
    def test_station_aligns_anatomical_front_with_heading_without_rescale(self):
        station = {"normalWorld": [0.01, 1, 0], "headingWorld": [1, 0, 0],
                   "worldXYZM": [12, 5, -8]}
        matrix = station_matrix(station)
        basis = matrix[:3, :3]
        np.testing.assert_allclose(basis @ basis.T, np.eye(3), atol=1e-12)
        self.assertAlmostEqual(np.linalg.det(basis), 1)
        self.assertGreater((FORWARD @ basis)[0], 0.99)
        np.testing.assert_allclose(world_points([[0, 0, 0]], matrix), [[12, 5, -8]])

    def test_bent_two_joint_leg_keeps_lengths_and_bends_forward(self):
        hip, ankle = np.array([0., 0.8, 0.]), np.zeros(3)
        knee = knee_target(hip, ankle, 0.43, 0.42)
        self.assertAlmostEqual(np.linalg.norm(knee - hip), 0.43)
        self.assertAlmostEqual(np.linalg.norm(ankle - knee), 0.42)
        self.assertGreater(knee @ FORWARD, 0)
        with self.assertRaisesRegex(ValueError, "Unreachable stance"):
            knee_target(hip, ankle, 0.35, 0.36)

    def test_ground_normal_support_and_sole_offset(self):
        terrain = Terrain.__new__(Terrain)
        triangle = np.array([[[-1., 0., -1.], [-1., 0., 1.], [1., 0.2, 0.]]])
        terrain.surfaces = [("/Ground", GroundTriangles(triangle, np.array([23])))]
        points = np.array([[0., 0., 0.], [0.1, 0., 0.02]])
        offset = foot_offset(terrain, np.eye(4), points, 0.22)
        self.assertAlmostEqual(offset[2], -0.22)
        posed = points + offset
        heights, _, _ = terrain.hits(posed)
        self.assertAlmostEqual((posed[:, 1] - heights).min(), 0.0005)
        support = terrain.contact(posed[1])
        np.testing.assert_allclose(support["normal"], [-0.099503719, 0.995037190, 0.])
        self.assertEqual(support["face"], 23)

    def test_swing_progress_holds_at_boundaries(self):
        self.assertEqual(progress(448, 459, 474), 0)
        self.assertEqual(progress(459, 459, 474), 0)
        self.assertAlmostEqual(progress(466.5, 459, 474), 0.5)
        self.assertEqual(progress(474, 459, 474), 1)
        self.assertEqual(progress(482, 459, 474), 1)

    def test_wrong_pin_fails_closed(self):
        with mock.patch("w001_trooper_action.sha256", return_value="changed"):
            with self.assertRaisesRegex(ValueError, "Input pin mismatch"):
                verify_pins(Path("."))

    def test_existing_generation_is_preserved(self):
        with TemporaryDirectory() as folder:
            parent = Path(folder)
            output = parent / "reserved"
            output.mkdir()
            alert = output / "hero.usda"
            alert.write_text("keep", encoding="utf-8")
            with self.assertRaises(FileExistsError):
                publish(parent, output)
            self.assertEqual(alert.read_text(encoding="utf-8"), "keep")

    def test_swept_bounds_include_motion_and_padding_in_each_local_space(self):
        displaced = np.eye(4)
        displaced[3, :3] = [0., -0.5, 0.]
        rig = mock.Mock()
        rig.skin_points.side_effect = [
            [[0., 0., 0.], [1., 1., 1.]], [[-0.2, -0.1, 0.], [0.9, 1.2, 1.]],
        ]
        with mock.patch("w001_trooper_action.space_matrices",
                        return_value={"/Rig": np.eye(4), "/Mesh": displaced}):
            actual = swept_extents(rig, [0., 0.125])
        np.testing.assert_allclose(actual["/Rig"], [[-0.203, -0.103, -0.003],
                                                     [1.003, 1.203, 1.003]])
        np.testing.assert_allclose(actual["/Mesh"], [[-0.203, -0.603, -0.003],
                                                      [1.003, 0.703, 1.003]])
