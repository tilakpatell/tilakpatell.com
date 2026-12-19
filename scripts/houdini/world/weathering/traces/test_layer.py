"""The layer: one `over` per prim, so USD can read it (a root prim twice is an error)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layer  # noqa: E402


class LayerTest(unittest.TestCase):
    def test_one_root(self):
        files = {k: f"./{k}.exr" for k in ("farA", "farC", "nearA", "nearC", "cover")}
        t = layer.usda("/World/Ground/street", "/World/Looks/street_ground", files, (0.1, 0.1, 0.4, 0.5), 0.09, "x")
        roots = [ln for ln in t.splitlines() if ln.startswith("over ") or ln.startswith("def ")]
        self.assertEqual(roots, ['over "World"'])
        self.assertIn("displacebound = 0.09000", t)
        self.assertEqual(t.count("{"), t.count("}"))


if __name__ == "__main__":
    unittest.main()
