# Changelog

All notable changes to the Headlamp Rook Plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.0] - 2026-12-30

### Added

- Select a Kubernetes cluster when several are active in Headlamp
- See when the last Ceph report is old or checks are paused, and reload the page to reconnect watches
- Copy object store endpoints and use Spanish translations for page headings, controls and table labels
- Preserve previous releases in Artifact Hub and show the plugin logo

### Fixed

- Report daemon readiness per Ceph namespace, retain readable results after partial failures and distinguish incomplete discovery from missing pods
- Load only the lists a page uses and keep storage counts unavailable until their sources can be read
- Match claims to the correct volume and cluster, and close details when a watched object is replaced
- Show passive MDS standby mode, incomplete preparation jobs and setup guidance for an empty cluster list
- Verify the exact packaged files, checksum, catalog metadata and CI thresholds before publishing

## [1.1.0] - 2026-12-30

### Added

- **Health checks** — the Overview lists the Ceph health checks behind a warning or error, and when health was last checked
- **All daemons** — the Pods page and Daemon Health cover MDS, RGW, NFS, mirroring, CSI node plugins, the CSI operator, exporters, crash collectors and OSD prepare jobs, and name expected daemons that are missing
- **Any namespace** — clusters are found in every namespace instead of only in `rook-ceph`, and external clusters are recognised
- **Bucket and NFS classes** — StorageClasses for object buckets and CephFS over NFS are listed and labelled
- **Links** — pods, nodes, volumes, claims, StorageClasses and Rook resources link to their Headlamp pages
- **Sorting, search and filters** in the plugin's tables

### Changed

- **Live data** — Ceph resources and pods update as they change, so the Refresh button is gone
- **Fewer requests** — lists are cached and loaded in parallel, and a claim's page reads one volume instead of making 20 requests
- **Redundancy** — pools show "3× replicated" or "EC 4+2" instead of a replica count
- **Minimum Headlamp version** is now 0.26
- **Repository** moved to `farhoodlabs/headlamp-rook-plugin`

### Removed

- **App bar badge** — the cluster health badge in the top bar

### Fixed

- **Dark theme** — detail panels were white with near-white text
- **Keyboard access** — detail panels take focus, close on Escape and return focus
- **Capacity bar** highlighted the free space instead of the used space
- **Errors** — a failed or forbidden request is reported instead of looking like a missing cluster
- **Pending claims** — claims waiting for a volume are shown; they were always left out
- **Replicated pools** no longer show an "Erasure Coding" section full of zeros
- **Status colours** — unknown phases are neutral instead of red, and external clusters (`Connected`) are green
- **Shared table columns** keep the settings of the plugin that added them first, and no longer fail when that column has no custom rendering

## [1.0.2] - 2026-04-15

### Fixed

- Correct the archive checksum published on ArtifactHub

## [1.0.1] - 2026-04-15

### Fixed

- Release workflow and ArtifactHub archive URL

## [1.0.0] - 2026-03-24

### Added

- **Test infrastructure** — added `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `react`, `react-dom`, `@types/react`, `@types/react-dom`, `react-router-dom`, `@mui/material`, and `notistack` as devDependencies so the test suite can run in CI without requiring the full Headlamp monorepo
- **`vitest.config.mts`** — added `define: { 'process.env.NODE_ENV': '"test"' }` block to fix test environment compatibility with jsdom and React 18
- **CI: dual-approval caller workflow** — two-reviewer gate before any release can proceed

### Changed

- **Version bump to 1.0.0** — first stable release; all core features (Overview, Block Pools, Filesystems, Object Stores, Storage Classes, Volumes, Pods pages; StorageClass/PV column injection; PVC/PV/Pod detail sections; App Bar badge; RookCephDataContext) are considered production-ready
- **Lock file** — switched from `package-lock.json` to `pnpm-lock.yaml`; project now uses pnpm as the canonical package manager

## [0.2.8] - 2026-03-19

### Security

- Override vulnerable versions of `tar` and `undici` in the build tooling

## [0.2.7] - 2026-03-09

### Added

- `LICENSE` file (Apache-2.0)

## [0.2.6] - 2026-03-04

### Fixed

- **AppBarClusterBadge registration** — cluster health badge in the Headlamp top nav bar was implemented but never registered; now wired up via `registerAppBarAction`
- **CSI pod label mismatch** — `CephPodDetailSection` now recognizes both legacy (`csi-rbdplugin-provisioner`) and Rook 1.12+ (`rook-ceph.rbd.csi.ceph.com-ctrlplugin`) CSI pod labels
- **Duplicate `parseStorageToBytes`** — removed local copy from `OverviewPage`; imports shared implementation from `k8s.ts`
- **ObjectStore endpoint type safety** — added `endpoints` field to `CephObjectStoreStatus` interface, eliminating unsafe double-cast
- **Redundant guard** — removed duplicate `storageClasses.length > 0` condition in `OverviewPage`

### Added

- **Sidebar entries** for Storage Classes and Volumes pages — both are now navigable from the sidebar instead of only accessible via direct URL
- **Drawer accessibility** — all detail panel drawers now include `role="dialog"`, `aria-modal`, `aria-labelledby`, and Escape key handling

### Changed

- **Theme-aware colors** — replaced hardcoded hex colors with CSS custom properties (`var(--mui-palette-*)`) in `AppBarClusterBadge`, `ClusterStatusCard`, and `OverviewPage` for dark/light theme compatibility
- **API URL constants** — `RookCephDataContext` now uses `ROOK_CEPH_API_GROUP` and `ROOK_CEPH_API_VERSION` constants instead of string literals
- **`extractJsonData` hoisted** — moved from inside the component render body to module-level function

### Removed

- **Dead code** — removed unused `extractPoolFromVolumeHandle` function from `k8s.ts`

## [0.2.5] - 2026-03-04

Release workflow fixes only.

## [0.2.4] - 2026-03-04

Release workflow fixes only.

## [0.2.2] - 2026-02-19

### Changed

- **Package name** — renamed from `headlamp-rook-plugin` to `rook` so the plugin displays correctly in Headlamp's Plugins list

## [0.2.1] - 2026-02-19

### Fixed

- **Duplicate columns** — Protocol and Pool columns on mixed-driver clusters (rook-ceph + tns-csi) are now merged into a single shared column rather than duplicated; whichever plugin loads first owns the column and the second merges into it

### Changed

- **Sidebar label** — top-level navigation entry renamed from `Rook-Ceph` to `Rook`

## [0.2.0] - 2026-02-19

### Changed

- **Rename** — plugin renamed from `headlamp-rook-ceph-plugin` to `headlamp-rook-plugin`

## [0.1.3] - 2026-02-19

### Fixed

- **Protocol column** — renamed `Type` → `Protocol` with short values (`RBD`, `CephFS`) to match tns-csi column naming convention on shared native tables

## [0.1.2] - 2026-02-19

### Fixed

- **Column naming** — renamed `Rook Type` → `Type` and `Cluster ID` → `Cluster` in StorageClass and PV column processors

## [0.1.1] - 2026-02-19

### Fixed

- **StorageClass/PV column injection** — removed redundant `Rook Type` label prefix; standardized column headers across plugins

## [0.1.0] - 2026-02-18

### Added

- **Overview Dashboard** — CephCluster health (HEALTH_OK/WARN/ERR), cluster capacity PercentageBar, storage resource counts (block pools, filesystems, object stores, PVs, PVCs), daemon pod health summary, non-Bound PVC alert table
- **Block Pools page** — CephBlockPool table with phase, replication, failure domain, mirroring; slide-in detail panel with erasure coding and status info
- **Storage Classes page** — Rook-Ceph StorageClass table with type (Block/Filesystem), pool, provisioner, reclaim policy, expansion; slide-in detail panel with parameters
- **Volumes page** — Rook-Ceph PV table with capacity, access modes, reclaim, pool, claim; slide-in detail panel with full CSI volume attributes
- **Pods page** — all Rook-Ceph daemon pods grouped by role with ready/total counts and restart tracking
- **StorageClass column injection** — adds Rook Type, Pool, and Cluster ID columns to native Headlamp StorageClass table
- **PV column injection** — adds Rook Type and Pool columns to native Headlamp PV table
- **PVC Detail Injection** — Rook-Ceph section automatically injected into Headlamp's PVC detail view showing driver, type, pool, volume handle, and PV name
- **PV Detail Injection** — Rook-Ceph section injected into PV detail view with full CSI volume attributes
- **Pod Detail Injection** — Ceph daemon role badge (Operator, MON, OSD, MGR, etc.) injected into matching Pod detail pages
- **App Bar Badge** — cluster health badge in top nav bar, color-coded green/orange/red; hidden when no CephCluster present
- **RookCephDataContext** — shared React context provider for all plugin pages; fetches CephCluster, CephBlockPool, CephFilesystem, CephObjectStore CRDs plus daemon pods
- **Multi-provisioner support** — handles both default `rook-ceph.*` and custom-namespace provisioner strings

### Infrastructure

- GitHub repository with CI (lint + type-check + test) and release workflows
- Unit tests with Vitest + @testing-library/react
- TypeScript strict mode with zero `any` types
- ESLint + Prettier code quality tooling

[Unreleased]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.8...v1.0.0
[0.2.8]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.2...v0.2.4
[0.2.2]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/farhoodlabs/headlamp-rook-plugin/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/farhoodlabs/headlamp-rook-plugin/releases/tag/v0.1.0
