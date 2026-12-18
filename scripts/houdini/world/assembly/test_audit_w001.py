import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from audit_w001 import validate_output, write_report


class OutputSafetyTests(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory(prefix="w001-audit-")
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.source = self.root / "stage.usda"
        self.source.write_bytes(b"#usda 1.0\n")
        self.original = self.source.read_bytes()

    def assert_alias_rejected(self, output):
        result = subprocess.run(
            [sys.executable, "-B", str(Path(__file__).with_name("audit_w001.py")),
             str(self.source), "--output", str(output)],
            capture_output=True, text=True, check=False,
        )
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn("Output aliases input", result.stderr)
        self.assertEqual(self.source.read_bytes(), self.original)
        self.assertEqual(output.read_bytes(), self.original)

    def test_direct_alias(self):
        self.assert_alias_rejected(self.source)

    def test_parent_alias(self):
        sibling = self.root / "sibling"
        sibling.mkdir()
        self.assert_alias_rejected(sibling / ".." / self.source.name)

    def test_hardlink_alias(self):
        alias = self.root / "hard.usda"
        os.link(self.source, alias)
        self.assert_alias_rejected(alias)

    def test_symlink_alias(self):
        alias = self.root / "sym.usda"
        try:
            alias.symlink_to(self.source)
        except OSError as error:
            self.skipTest(str(error))
        self.assert_alias_rejected(alias)

    def test_refuses_existing_proof_and_creation_race(self):
        proof = self.root / "proof.json"
        validate_output(proof, (self.source,))
        proof.write_bytes(b"previous proof")
        with self.assertRaises(FileExistsError):
            validate_output(proof, (self.source,))
        with self.assertRaises(FileExistsError):
            write_report(proof, {"draft": True})
        self.assertEqual(proof.read_bytes(), b"previous proof")

    def test_new_proof_and_serialization_failure(self):
        proof = self.root / "proof.json"
        with self.assertRaises(ValueError):
            write_report(proof, {"not_finite": float("nan")})
        self.assertFalse(proof.exists())
        write_report(proof, {"issues": []})
        self.assertEqual(json.loads(proof.read_bytes()), {"issues": []})


if __name__ == "__main__":
    unittest.main()
