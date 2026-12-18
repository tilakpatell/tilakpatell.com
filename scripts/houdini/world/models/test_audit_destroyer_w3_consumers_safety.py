"""Focused output-safety controls for the private W3 replay."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import unittest

from audit_destroyer_w3_consumers import CLOSE, emit, output_directory, stage_wrapper


class OutputSafety(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.out = self.root / "private"
        self.out.mkdir()
        self.other = self.root / "elsewhere"
        self.other.mkdir()

    def make_symlink(self, link, target, **kwargs):
        try:
            link.symlink_to(target, **kwargs)
        except OSError as error:
            if getattr(error, "winerror", None) == 1314:
                self.skipTest("Windows does not grant this process symlink creation")
            raise

    def test_dangling_output_symlink(self):
        target = self.other / "escaped.usda"
        link = self.out / "camera.usda"
        self.make_symlink(link, target)
        with self.assertRaises((OSError, RuntimeError)):
            emit(self.out, link.name, "private")
        self.assertTrue(link.is_symlink())
        self.assertFalse(target.exists())

    def test_output_directory_link(self):
        alias = self.root / "redirect"
        self.make_symlink(alias, self.other, target_is_directory=True)
        with self.assertRaises((OSError, RuntimeError)):
            emit(alias, "camera.usda", "private")
        self.assertFalse((self.other / "camera.usda").exists())

    @unittest.skipUnless(os.name == "nt", "NTFS junction")
    def test_output_directory_junction(self):
        alias = self.root / "redirect"
        result = subprocess.run(["cmd.exe", "/d", "/c", "mklink", "/J", str(alias), str(self.other)],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(alias.is_junction())
        with self.assertRaises((OSError, RuntimeError)):
            with output_directory(alias):
                self.fail("Junction accepted as output directory")

    def test_existing_file_is_immutable(self):
        path = emit(self.out, "camera.usda", "first\n")
        self.assertEqual(emit(self.out, path.name, "first\n"), path)
        with self.assertRaisesRegex(RuntimeError, "Immutable handoff differs"):
            emit(self.out, path.name, "second\n")
        self.assertEqual(path.read_bytes(), b"first\n")

    def test_existing_hardlink(self):
        original = emit(self.out, "first.usda", "unchanged")
        link = self.out / "second.usda"
        link.hardlink_to(original)
        with self.assertRaisesRegex(RuntimeError, "Unsafe existing output"):
            emit(self.out, link.name, "unchanged")

    def test_leaf_path_traversal(self):
        with self.assertRaisesRegex(ValueError, "Invalid output name"):
            emit(self.out, "../elsewhere/escape.usda", "private")
        self.assertFalse((self.other / "escape.usda").exists())

    def test_dangling_render_product(self):
        target = self.other / "escaped.exr"
        self.make_symlink(self.out / "camera.exr", target)
        with self.assertRaisesRegex(RuntimeError, "Render product path is already occupied"):
            stage_wrapper(self.out, "camera.usda", [], CLOSE)
        self.assertFalse((self.out / "camera.usda").exists())
        self.assertFalse(target.exists())

    def test_optimized_python_fails_before_output(self):
        script = Path(__file__).with_name("audit_destroyer_w3_consumers.py")
        target = self.out / "optimized"
        result = subprocess.run([sys.executable, "-O", "-B", str(script), str(self.root),
                                 "--out", str(target), "--pins", str(self.root / "absent.json")],
                                capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("W3 requires Python assertions", result.stderr)
        self.assertFalse(target.exists())


if __name__ == "__main__":
    unittest.main()
