#!/usr/bin/env bash
# Run the same checks on pull requests and on the prepared release.
set -euo pipefail
if git grep -IlEi '\.svc\.cluster\.local|[a-z0-9_-]+\.[a-z0-9_-]+\.svc\b' -- . ':!scripts/check.sh'; then
  echo "::error::Replace internal service names in the listed files with placeholders."
  exit 1
fi
python3 scripts/validate_artifacthub.py "$@"
python3 -m unittest discover -s scripts
pnpm run audit:ci
pnpm run lint
pnpm run tsc
pnpm run format:check
pnpm run test:coverage
