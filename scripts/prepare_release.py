#!/usr/bin/env python3
"""Write a release into package.json and artifacthub-pkg.yml.

  prepare_release.py version 1.2.3 --notes notes.md
      Set the version, date and archive URL, and copy the changes from CHANGELOG.md.
  prepare_release.py checksum headlamp-rook-plugin-1.2.3.tar.gz
      Record the checksum of the packaged plugin.
"""

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

REPOSITORY = "https://github.com/farhoodlabs/headlamp-rook-plugin"
# Keep a Changelog headings and the ArtifactHub change kinds are the same words.
KINDS = ("added", "changed", "deprecated", "removed", "fixed", "security")


def changelog_section(changelog: str, version: str) -> str:
    match = re.search(
        rf"^## \[{re.escape(version)}\][^\n]*\n(.*?)(?=^## \[|^\[[^\]]+\]: |\Z)",
        changelog,
        re.MULTILINE | re.DOTALL,
    )
    if not match or not match.group(1).strip():
        raise SystemExit(f"CHANGELOG.md has no section for {version}")
    return match.group(1).strip()


def parse_changes(section: str) -> list[tuple[str, str]]:
    """Returns (kind, description) for each top-level bullet, as plain text."""
    changes = []
    kind = None
    for line in section.splitlines():
        if heading := re.match(r"### (\w+)", line):
            kind = heading.group(1).lower()
        elif line.startswith("- ") and kind in KINDS:
            text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line[2:])
            changes.append((kind, re.sub(r"\*\*|`", "", text).strip()))
    if not changes:
        raise SystemExit("The changelog section lists no changes under a known heading")
    return changes


def replace_once(text: str, pattern: str, replacement: str) -> str:
    result, count = re.subn(pattern, lambda _: replacement, text, flags=re.MULTILINE | re.DOTALL)
    if count != 1:
        raise SystemExit(f"Expected one match for {pattern!r}, found {count}")
    return result


def set_version(version: str, notes: Path | None) -> None:
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise SystemExit(f"'{version}' is not a version in X.Y.Z form")
    section = changelog_section(Path("CHANGELOG.md").read_text(encoding="utf-8"), version)
    changes = "".join(
        f"  - kind: {kind}\n    description: {json.dumps(text, ensure_ascii=False)}\n"
        for kind, text in parse_changes(section)
    )
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    archive = f"{REPOSITORY}/releases/download/v{version}/headlamp-rook-plugin-{version}.tar.gz"

    package = Path("package.json")
    package.write_text(
        replace_once(
            package.read_text(encoding="utf-8"), r'^  "version": "[^"]*"', f'  "version": "{version}"'
        ),
        encoding="utf-8",
    )

    metadata = Path("artifacthub-pkg.yml")
    text = metadata.read_text(encoding="utf-8")
    text = replace_once(text, r"^version: [^\n]*", f'version: "{version}"')
    text = replace_once(text, r"^createdAt: [^\n]*", f'createdAt: "{now}"')
    text = replace_once(text, r"^changes:\n(?:  [^\n]*\n)+", f"changes:\n{changes}")
    text = replace_once(
        text, r"^  headlamp/plugin/archive-url: [^\n]*", f'  headlamp/plugin/archive-url: "{archive}"'
    )
    metadata.write_text(text, encoding="utf-8")

    if notes:
        notes.write_text(section + "\n", encoding="utf-8")


def set_checksum(archive: Path) -> None:
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    metadata = Path("artifacthub-pkg.yml")
    text = metadata.read_text(encoding="utf-8")
    # ArtifactHub only reads a version again when its digest changes.
    text = replace_once(text, r"^digest: [^\n]*", f"digest: {digest}")
    text = replace_once(
        text,
        r"^  headlamp/plugin/archive-checksum: [^\n]*",
        f"  headlamp/plugin/archive-checksum: sha256:{digest}",
    )
    metadata.write_text(text, encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    version = commands.add_parser("version")
    version.add_argument("version")
    version.add_argument("--notes", type=Path)
    checksum = commands.add_parser("checksum")
    checksum.add_argument("archive", type=Path)
    args = parser.parse_args()

    if args.command == "version":
        set_version(args.version, args.notes)
    else:
        set_checksum(args.archive)
    return 0


if __name__ == "__main__":
    sys.exit(main())
