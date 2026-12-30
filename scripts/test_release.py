"""Offline failure cases for release validation."""
import copy
import hashlib
import io
import json
import tarfile
import tempfile
import unittest
from pathlib import Path

import yaml
from validate_artifacthub import ARCHIVE_CHECKSUM, ARCHIVE_URL, validate


class CatalogTest(unittest.TestCase):
    def setUp(self):
        self.catalog = yaml.safe_load(Path("artifacthub-pkg.yml").read_text())
        self.package = json.loads(Path("package.json").read_text())

    def test_current(self):
        self.assertEqual(validate(self.catalog, self.package), [])

    def test_inconsistent_digest(self):
        for value in [None, "", "0" * 64, "123"]:
            with self.subTest(value=value):
                self.assertTrue(validate(dict(self.catalog, digest=value), self.package))

    def test_missing_compat(self):
        for name in ["distro-compat", "version-compat"]:
            for value in [None, " ", [], 23]:
                pkg = copy.deepcopy(self.catalog)
                pkg["annotations"]["headlamp/plugin/" + name] = value
                self.assertTrue(validate(pkg, self.package))

    def test_unexpected_sample_and_incorrect_checksum(self):
        name = self.catalog["annotations"][ARCHIVE_URL].split("/")[-1]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, name)
            with tarfile.open(path, "w:gz") as archive:
                archive.addfile(tarfile.TarInfo("headlamp-rook-plugin/sample.png"), io.BytesIO())
            errors = validate(self.catalog, self.package, path)
            self.assertIn("Archive SHA-256 differs from digest", errors)
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            self.catalog["digest"] = digest
            self.catalog["annotations"][ARCHIVE_CHECKSUM] = "sha256:" + digest
            self.assertEqual(validate(self.catalog, self.package, path),
                             ["Unexpected entry in release archive"])
