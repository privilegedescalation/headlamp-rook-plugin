#!/usr/bin/env python3
"""Check artifacthub-pkg.yml: required fields, and that it agrees with package.json."""

import hashlib
import json
import tarfile
from pathlib import Path
import re
import sys
from datetime import datetime, timezone

import yaml

ARCHIVE_URL = "headlamp/plugin/archive-url"
ARCHIVE_CHECKSUM = "headlamp/plugin/archive-checksum"


def validate(pkg: dict, package_json: dict, archive=None) -> list[str]:
    errors = []

    for field in ("version", "name", "description", "homeURL", "createdAt", "provider"):
        if not pkg.get(field):
            errors.append(f"Missing required field: {field}")

    version = str(pkg.get("version", ""))
    if version and not re.fullmatch(r"\d+\.\d+\.\d+", version):
        errors.append(f"version '{version}' is not SemVer (expected X.Y.Z)")
    if version != package_json.get("version"):
        errors.append(
            f"version '{version}' does not match package.json ('{package_json.get('version')}')"
        )

    created = str(pkg.get("createdAt", ""))
    try:
        if datetime.fromisoformat(created.replace("Z", "+00:00")) > datetime.now(timezone.utc):
            errors.append(f"createdAt '{created}' is in the future")
    except (TypeError, ValueError):
        errors.append(f"createdAt '{created}' is not an RFC 3339 timestamp")

    if not pkg.get("changes"):
        errors.append("changes is empty; describe what this version changes")

    annotations = pkg.get("annotations") or {}
    archive_url = str(annotations.get(ARCHIVE_URL, ""))
    checksum = str(annotations.get(ARCHIVE_CHECKSUM, ""))
    if not archive_url:
        errors.append(f"Missing annotation: {ARCHIVE_URL}")
    elif f"/v{version}/" not in archive_url or not archive_url.endswith(f"-{version}.tar.gz"):
        errors.append(f"{ARCHIVE_URL} does not point at version {version}: {archive_url}")
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", checksum):
        errors.append(f"{ARCHIVE_CHECKSUM} must be sha256:<64 hex chars>, got '{checksum}'")

    digest = str(pkg.get("digest", ""))
    if not re.fullmatch(r"[0-9a-f]{64}", digest) or checksum != f"sha256:{digest}":
        errors.append("digest must be the archive SHA-256 and match the checksum")
    for key in ("headlamp/plugin/version-compat", "headlamp/plugin/distro-compat"):
        if not isinstance(annotations.get(key), str) or not annotations[key].strip():
            errors.append(f"Missing compatibility annotation: {key}")

    if archive is not None:
        if hashlib.sha256(archive.read_bytes()).hexdigest() != digest:
            errors.append("Archive SHA-256 differs from digest")
        if not archive_url.endswith("/" + archive.name):
            errors.append("Archive name differs from published URL")
        errors.extend(check_contents(archive, package_json))
    return errors


def check_contents(archive, manifest):
    """Only the reviewed runtime files may ship. Reject links and duplicate members."""
    expected = {"main.js": Path("dist/main.js"), "package.json": Path("package.json")}
    for locale in manifest.get("headlamp", {}).get("i18n", []):
        path = f"locales/{locale}/translation.json"
        expected[path] = Path(path)
    prefix = "headlamp-rook-plugin/"
    allowed_dirs = {prefix.rstrip("/")}
    for name in expected:
        allowed_dirs.update(str(p) for p in Path(prefix + name).parents)
    with tarfile.open(archive, "r:gz") as bundle:
        for entry in bundle:
            if entry.isdir() and entry.name in allowed_dirs:
                continue
            path = expected.pop(entry.name[len(prefix):], None)
            if not entry.isfile() or not entry.name.startswith(prefix) or path is None:
                return ["Unexpected entry in release archive"]
            if bundle.extractfile(entry).read() != path.read_bytes():
                return ["Archive contents do not match the prepared release"]
    return ["Missing runtime files in release archive"] if expected else []


def main() -> int:
    with open("artifacthub-pkg.yml", encoding="utf-8") as f:
        pkg = yaml.safe_load(f)
    with open("package.json", encoding="utf-8") as f:
        package_json = json.load(f)

    errors = validate(pkg, package_json, Path(sys.argv[1]) if len(sys.argv) > 1 else None)
    for error in errors:
        print(f"::error::{error}")
    if not errors:
        print(f"artifacthub-pkg.yml valid: name={pkg['name']} version={pkg['version']}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
