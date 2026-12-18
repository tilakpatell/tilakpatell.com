import os
import tempfile
import unittest

try:
    import pbr_audit
    from pxr import Sdf, Usd, UsdGeom, UsdShade
except ImportError:         # needs hython (or Python with pxr, numpy, OpenImageIO)
    pbr_audit = None


def flat_clay_stage():
    stage = Usd.Stage.CreateInMemory()
    UsdGeom.Mesh.Define(stage, '/World/clay')
    mat = UsdShade.Material.Define(stage, '/World/Looks/grey')
    sh = UsdShade.Shader.Define(stage, '/World/Looks/grey/surface')
    sh.CreateIdAttr('ND_standard_surface_surfaceshader')
    sh.CreateInput('base_color', Sdf.ValueTypeNames.Color3f).Set((0.18, 0.18, 0.18))
    sh.CreateInput('specular_roughness', Sdf.ValueTypeNames.Float).Set(0.5)
    out = sh.CreateOutput('out', Sdf.ValueTypeNames.Token)
    mat.CreateSurfaceOutput('mtlx').ConnectToSource(out)
    return stage


@unittest.skipIf(pbr_audit is None, 'no pxr')
class PbrAudit(unittest.TestCase):
    def test_names_say_what_a_map_is(self):
        c = pbr_audit.classify
        self.assertEqual(c('/t/rusty_painted_metal_diff_8k.jpg'), 'colour')
        self.assertEqual(c('/t/weathered_planks_rough_8k.jpg'), 'rough')
        self.assertEqual(c('/t/clay_plaster_disp_8k.exr'), 'height')
        self.assertEqual(c('/t/ammo_box_nor_gl_4k.jpg'), 'normal')
        self.assertEqual(c('/t/detail-1/detail_alb.png'), 'detail')
        self.assertEqual(c('/t/detail/v001/ratio.png'), 'detail')
        self.assertEqual(c('/t/binding/column.exr'), 'mask')

    def test_texel_need_matches_plan(self):
        class Cam:
            name = 'walk'
            focal = 28.0
        need, shot = pbr_audit.texel_need(Cam, 1.0)       # nearer than the walk shot sees: held to its 3.5 m
        self.assertEqual(shot, 'walk')
        self.assertAlmostEqual(need, 850, delta=5)         # PLAN: walk 850 at 3.5 m

    def test_triangles_of_a_quad_and_a_triangle(self):
        face, i0, i1, i2 = pbr_audit.triangles([4, 3])
        self.assertEqual(list(face), [0, 0, 1])
        self.assertEqual(list(i0), [0, 0, 4])

    def test_flat_grey_material_is_clay(self):
        stage = flat_clay_stage()
        rec = pbr_audit.audit_material(stage.GetPrimAtPath('/World/Looks/grey'))
        codes = {c for _, c, _ in rec['findings']}
        self.assertIn('flat-colour', codes)
        self.assertIn('rough-const', codes)
        self.assertIn('no-normal', codes)

    def test_render_settings_with_a_low_diffuse_limit_fail(self):
        stage = Usd.Stage.CreateInMemory()
        rs = stage.DefinePrim('/Render/frame', 'RenderSettings')
        rs.CreateAttribute('karma:global:diffuselimit', Sdf.ValueTypeNames.Int).Set(1)
        codes = {c for s, c, _ in pbr_audit.audit_render(stage)['findings'] if s == 'FAIL'}
        self.assertIn('diffuse-low', codes)

    def test_a_dome_with_infinite_texels_fails(self):
        import numpy as np
        import OpenImageIO as oiio
        d = tempfile.mkdtemp()
        path = os.path.join(d, 'dome.exr')
        px = np.ones((16, 32, 3), dtype=np.float32)
        px[8, 4] = np.inf
        buf = oiio.ImageBuf(oiio.ImageSpec(32, 16, 3, 'float'))
        buf.set_pixels(oiio.ROI(0, 32, 0, 16, 0, 1, 0, 3), px)
        buf.write(path)
        stage = Usd.Stage.CreateInMemory()
        dome = stage.DefinePrim('/World/Sky/Dome', 'DomeLight')
        dome.CreateAttribute('inputs:texture:file', Sdf.ValueTypeNames.Asset).Set(Sdf.AssetPath(path))
        codes = {c for s, c, _ in pbr_audit.audit_render(stage)['findings'] if s == 'FAIL'}
        self.assertIn('dome-inf', codes)


if __name__ == '__main__':
    unittest.main()
