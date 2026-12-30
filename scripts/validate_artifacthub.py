#!/usr/bin/env python3
"""Check artifacthub-pkg.yml: required fields, and that it agrees with package.json."""

import json
import re
import sys
from datetime import datetime, timezone

import yaml

ARCHIVE_URL = "headlamp/plugin/archive-url"
ARCHIVE_CHECKSUM = "headlamp/plugin/archive-checksum"


def validate(pkg: dict, package_json: dict) -> list[str]:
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

    return errors


def main() -> int:
    with open("artifacthub-pkg.yml", encoding="utf-8") as f:
        pkg = yaml.safe_load(f)
    with open("package.json", encoding="utf-8") as f:
        package_json = json.load(f)

    errors = validate(pkg, package_json)
    for error in errors:
        print(f"::error::{error}")
    if not errors:
        print(f"artifacthub-pkg.yml valid: name={pkg['name']} version={pkg['version']}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
