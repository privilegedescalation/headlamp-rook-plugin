# ADR 005: Headlamp List Hooks for All Data

**Status**: Accepted

**Date**: 2026-12-30

**Supersedes**: the data fetching strategy in [ADR 001](001-react-context-state.md). The single context remains.

---

## Context

ADR 001 fetched built-in resources with `useList()` and everything else with `ApiProxy.request()` in one effect. In practice:

- Each route, detail section and app bar action mounts its own provider, so every one of them repeated all requests. A claim's page made 20 of them, one after another, to show a single volume.
- Ceph health, capacity and pods were never updated while a page was open.
- Each request swallowed its own error. A user without permission was told that Rook is not installed.

---

## Decision

Read every list with Headlamp's `useList()` hooks. The Rook kinds get `KubeObject` subclasses, as in Headlamp's own plugins.

- CephClusters are listed in all namespaces. Pods are listed once per namespace that Rook runs in, and grouped by daemon in the client.
- Failures are part of the context value. Only a 404 for a custom resource counts as "none".
- Detail sections do without the provider and read at most one object.

---

## Consequences

- ✅ Lists are cached and shared between providers, loaded in parallel, and kept current by a watch
- ✅ Changing the cluster in Headlamp is handled by Headlamp
- ✅ Missing permissions are visible, per resource
- ⚠️ Requires Headlamp 0.26 or later
- ⚠️ Listing CephClusters needs cluster-wide read access to them, or Headlamp's "allowed namespaces" setting

---

## Alternatives Considered

1. **Polling with `ApiProxy.request()`** — Rejected. It would rebuild caching, cancellation and cluster switching that Headlamp already has.

2. **A context per resource type** — Not needed. The hooks already share their data, and pages combine several lists.
