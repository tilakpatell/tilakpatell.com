"""Regression checks for the W001 private crowd station search."""
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import numpy as np
from pxr import Usd, UsdGeom, Vt

from scripts.houdini.world.people.w001_crowd import QuadSurface, build, ray_blocked, station_candidates


class CrowdGeometryTests(unittest.TestCase):
    def test_ground_uses_authored_face_and_world_offset(self):
        stage = Usd.Stage.CreateInMemory()
        mesh = UsdGeom.Mesh.Define(stage, "/Road")
        mesh.CreatePointsAttr(Vt.Vec3fArray([(0, 0, 0), (2, 2, 0), (2, 2, 2), (0, 0, 2)]))
        mesh.CreateFaceVertexCountsAttr([4])
        mesh.CreateFaceVertexIndicesAttr([0, 1, 2, 3])
        ground = QuadSurface(mesh, np.array([10.0, 4.0, -3.0]))
        self.assertAlmostEqual(ground.y(np.array([11.25, -1.75])), 5.25)
        self.assertIsNone(ground.y(np.array([9.5, -2.0])))

    def test_seats_leave_center_and_edge_clear(self):
        road = dict(line=[[0, 0], [0, 10]], width=8.0)
        stations = list(station_candidates(road, 1.0))
        self.assertTrue(stations)
        for point, forward, cross, offset in stations:
            self.assertGreaterEqual(offset - 1.0, 1.25)
            self.assertLessEqual(offset + 1.0, 3.9)
            self.assertLess(point[1], 0.0)
            np.testing.assert_array_equal(forward, [0, -1])
            np.testing.assert_array_equal(cross, [-1, 0])
        self.assertEqual(list(station_candidates(dict(road, width=4.0), 1.0)), [])

    def test_los_rejects_inside_segment_only(self):
        boxes = np.array([[[2, -1, -1], [3, 1, 1]], [[-5, -2, -2], [-1, 2, 2]]])
        origin = np.zeros(3)
        self.assertTrue(ray_blocked(origin, np.array([4, 0, 0]), boxes))
        self.assertFalse(ray_blocked(origin, np.array([1, 0, 0]), boxes))
        self.assertFalse(ray_blocked(origin, np.array([4, 4, 0]), boxes))


class CrowdPublicationTests(unittest.TestCase):
    def test_occupied_output_preserves_existing_layer_and_receipt(self):
        with TemporaryDirectory() as folder:
            master = Path(folder)
            output = master / "crowd-v001"
            output.mkdir()
            artifacts = {"crowd.usda": b"existing layer", "placement.json": b"existing receipt"}
            for name, data in artifacts.items():
                (output / name).write_bytes(data)
            with self.assertRaises(FileExistsError):
                build(master, output)
            self.assertEqual({path.name: path.read_bytes() for path in output.iterdir()}, artifacts)

    def test_input_drift_discards_candidate(self):
        module = "scripts.houdini.world.people.w001_crowd"
        with TemporaryDirectory() as folder:
            master = Path(folder)
            output = master / "crowd-v001"
            with patch(f"{module}.verify_pins", side_effect=[None, ValueError("input drift")]):
                with patch(f"{module}.write_candidate",
                           side_effect=lambda _, scratch: (scratch / "crowd.usda").write_bytes(b"candidate")):
                    with self.assertRaisesRegex(ValueError, "input drift"):
                        build(master, output)
            self.assertEqual(list(master.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
