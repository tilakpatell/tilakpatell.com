"""CPU-only render preflight controls. No Houdini process is launched."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from pxr import Sdf, Usd, UsdGeom, UsdLux, UsdRender, UsdShade

import w001_render as render


class RenderPreflightTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        self.args = argparse.Namespace(
            stage=root / "input.usda", template=root / "template.usda",
            output=root / "attempt", representation="orbit", variant_set="coverage",
            camera=render.CAMERA, width=1920, height=1080, terrain_view=False,
        )
        template = Usd.Stage.CreateNew(str(self.args.template))
        UsdGeom.SetStageMetersPerUnit(template, 1)
        UsdGeom.SetStageUpAxis(template, "Y")
        UsdRender.Settings.Define(template, render.SETTINGS)
        template.GetRootLayer().Save()
        self.stage = Usd.Stage.CreateNew(str(self.args.stage))
        UsdGeom.SetStageMetersPerUnit(self.stage, 1)
        UsdGeom.SetStageUpAxis(self.stage, "Y")
        self.world = UsdGeom.Xform.Define(self.stage, "/World").GetPrim()
        variants = self.world.GetVariantSets().AddVariantSet("coverage")
        variants.AddVariant("orbit")
        variants.SetVariantSelection("orbit")
        UsdGeom.Camera.Define(self.stage, render.CAMERA)
        for name in ("SunA", "SunB"):
            UsdLux.DistantLight.Define(self.stage, f"/World/{name}")
        mesh = UsdGeom.Mesh.Define(self.stage, "/World/W001Globe/terrain")
        mesh.CreateExtentAttr([(-5232500,) * 3, (5232500,) * 3])
        mesh.CreateFaceVertexCountsAttr([4] * 6)
        mesh.CreateFaceVertexIndicesAttr([0, 1, 2, 3] * 6)
        mesh.CreatePointsAttr([(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)])
        self.mesh_binding = UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim())
        api = self.mesh_binding
        api.SetMaterialBindSubsetsFamilyType(UsdGeom.Tokens.partition)
        self.subsets = []
        for index in range(6):
            subset = api.CreateMaterialBindSubset(f"face_{index}", [index])
            material = UsdShade.Material.Define(self.stage, f"/World/Materials/m{index}")
            UsdShade.MaterialBindingAPI.Apply(subset.GetPrim()).Bind(material)
            self.subsets.append(subset)

    def prepare(self):
        self.stage.GetRootLayer().Save()
        render.prepare(self.args)

    def test_valid_partition_then_no_clobber(self):
        self.prepare()
        paths = list(self.args.output.iterdir())
        original = {path: path.read_bytes() for path in paths}
        with self.assertRaisesRegex(ValueError, "Attempt exists"):
            self.prepare()
        self.assertEqual(original, {path: path.read_bytes() for path in paths})

    def test_valid_partition_with_mesh_fallback(self):
        fallback = UsdShade.Material.Define(self.stage, "/World/Materials/fallback")
        self.mesh_binding.Bind(fallback)
        self.prepare()
        report = json.loads((self.args.output / "preflight.json").read_text())
        self.assertEqual(len(report["mesh_bindings"]), 7)

    def test_invalid_partition_with_mesh_fallback(self):
        fallback = UsdShade.Material.Define(self.stage, "/World/Materials/fallback")
        self.mesh_binding.Bind(fallback)
        self.subsets[-1].GetIndicesAttr().Set([4])
        with self.assertRaisesRegex(ValueError, "Invalid globe material partition"):
            self.prepare()

    def test_missing_material(self):
        self.stage.RemovePrim("/World/Materials/m0")
        with self.assertRaisesRegex(ValueError, "Unbound globe material subset"):
            self.prepare()

    def test_wrong_material_target_schema(self):
        path = Sdf.Path("/World/Materials/not_a_material")
        UsdGeom.Xform.Define(self.stage, path)
        self.subsets[0].GetPrim().GetRelationship("material:binding").SetTargets([path])
        with self.assertRaisesRegex(ValueError, "Unbound globe material subset"):
            self.prepare()

    def test_incompatible_variant(self):
        self.args.variant_set = "representation"
        with self.assertRaisesRegex(ValueError, "Incompatible W001 input"):
            self.prepare()

    def test_render_does_not_overwrite_raw(self):
        self.prepare()
        raw = self.args.output / "beauty.exr"
        raw.write_bytes(b"preserve")
        with patch.object(render.subprocess, "run") as process:
            with self.assertRaisesRegex(ValueError, "Attempt exists"):
                render.render(self.args)
        process.assert_not_called()
        self.assertEqual(raw.read_bytes(), b"preserve")


if __name__ == "__main__":
    unittest.main()
