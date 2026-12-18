from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, Vt

from check_contacts import (
    Pose, ground_triangles, main, masked_stage, verify_r001_inputs, world_points,
    write_verified_outputs,
)


class ContactChecks(unittest.TestCase):
    def test_quad_splits_bound_grade_and_ignore_holes(self):
        stage = Usd.Stage.CreateInMemory()
        ground = UsdGeom.Mesh.Define(stage, "/Ground")
        ground.CreatePointsAttr(Vt.Vec3fArray([
            (0, 0, 0), (1, 0, 0), (1, 1, 1), (0, 0, 1),
            (2, 5, 0), (3, 5, 0), (3, 5, 1), (2, 5, 1),
        ]))
        ground.CreateFaceVertexCountsAttr([4, 4])
        ground.CreateFaceVertexIndicesAttr(list(range(8)))
        ground.CreateHoleIndicesAttr([1])
        ground.AddTranslateOp().Set(Gf.Vec3d(10, 10, -10))
        rectangle = ((10, -10), (13, -9))
        points = np.array([[10.5, 20, -9.5], [12.5, 20, -9.5], [14, 20, -9.5]])
        for alternate, expected in ((False, 10.5), (True, 10.0)):
            height, faces = ground_triangles(ground, Pose(1), rectangle, alternate).grades(points)
            np.testing.assert_array_equal(faces, [0, -1, -1])
            np.testing.assert_array_equal(height, [expected, -np.inf, -np.inf])

    def test_matrix_transform_uses_world_axes_and_scale(self):
        matrix = Gf.Matrix4d(
            0, 0, -2, 0, 0, 2, 0, 0, 2, 0, 0, 0, 10, 20, 30, 1,
        )
        np.testing.assert_array_equal(world_points([[1, 2, 3]], matrix), [[16, 24, 28]])

    def test_strong_session_override_keeps_base_units_and_rate(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "base.usda"
            stage = Usd.Stage.CreateNew(str(path))
            UsdGeom.SetStageMetersPerUnit(stage, 1)
            stage.SetTimeCodesPerSecond(24)
            UsdGeom.Xform.Define(stage, "/Actor")
            stage.GetRootLayer().Save()
            mask = Usd.StagePopulationMask()
            mask.Add("/Actor")
            overlay = Sdf.Layer.CreateAnonymous("test.usda")
            Sdf.CreatePrimInLayer(overlay, "/Actor").typeName = "SkelRoot"
            reopened = masked_stage(path, mask, [overlay])
            self.assertEqual(reopened.GetPrimAtPath("/Actor").GetTypeName(), "SkelRoot")
            self.assertEqual(UsdGeom.GetStageMetersPerUnit(reopened), 1)
            self.assertEqual(reopened.GetTimeCodesPerSecond(), 24)
            with self.assertRaisesRegex(ValueError, "requires exact r001"):
                verify_r001_inputs(reopened)

    def test_output_guard_refuses_changed_file_before_creating_others(self):
        with tempfile.TemporaryDirectory() as folder:
            receipt = Path(folder) / "proof.json"
            layer = Path(folder) / "rigs.usda"
            receipt.write_bytes(b"previous")
            with self.assertRaisesRegex(ValueError, "different bytes"):
                write_verified_outputs({layer: b"layer", receipt: b"replacement"})
            self.assertFalse(layer.exists())
            self.assertEqual(receipt.read_bytes(), b"previous")
            write_verified_outputs({layer: b"layer", receipt: b"previous"})
            self.assertEqual(layer.read_bytes(), b"layer")

    def test_changed_source_at_publication_writes_neither_output(self):
        repair = Sdf.Layer.CreateAnonymous("repair.usda")
        with (
            patch("sys.argv", ["check_contacts.py", "base.usda", "--repair-layer",
                               "repair.usda", "--output", "proof.json"]),
            patch("check_contacts.type_repair", return_value=(repair, {})),
            patch("check_contacts.audit", return_value={}),
            patch("check_contacts.open_baseline", return_value=object()),
            patch("check_contacts.verify_r001_inputs", side_effect=ValueError("source changed")),
            patch("check_contacts.write_verified_outputs") as emit,
        ):
            with self.assertRaisesRegex(ValueError, "source changed"):
                main()
            emit.assert_not_called()


if __name__ == "__main__":
    unittest.main()
