# 006 Scope reads to the active cluster and page

## Status

Accepted. Updates the scope in ADR 004 and preserves the read-only model.

## Context

Several Kubernetes clusters can have resources with the same name. Each cluster can host independent Ceph deployments. Viewers can have different access in each namespace.

## Decision

Use one selected Kubernetes cluster per plugin view and the source cluster for native details. Subscribe only to the lists required by that route through Headlamp hooks. Scope pod watches to discovered namespaces and respect allowed namespaces. Keep successful results when one namespace fails. Treat dependent counts as unavailable while inputs are incomplete.

## Consequences

The overview uses more lists than individual resource pages. A custom operator namespace may be unknown before a provisioner is created. The plugin retains Headlamp's watch lifecycle and supplies a page reload for recovery.

## Alternatives considered

Combining all selections into one table would require cluster-qualified joins throughout. Watching all pods would broaden permissions and load unrelated workloads.
