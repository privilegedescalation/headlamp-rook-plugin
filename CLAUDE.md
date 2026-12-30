# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Headlamp plugin for Rook-Ceph cluster visibility.

- **Plugin name**: `rook`
- **Rook-Ceph API group**: `ceph.rook.io/v1`
- **Namespace**: discovered from the CephCluster resources; `rook-ceph` is only the default
- **Reference plugin**: `../headlamp-polaris-plugin`

## Commands

Use pnpm (version pinned in `package.json`) on Node 22 or 24. The Headlamp CLI crashes on Node 26.

```bash
pnpm start             # dev server with hot reload
pnpm run build         # production build
pnpm run package       # package for headlamp
pnpm run tsc           # TypeScript type check (no emit)
pnpm run lint          # ESLint, warnings fail
pnpm run lint:fix      # ESLint with auto-fix
pnpm run format        # Prettier write
pnpm run format:check  # Prettier check
pnpm test              # vitest run (all tests)
pnpm run test:coverage # with coverage thresholds, as CI runs it
pnpm run audit:ci      # fails on high or critical advisories
pnpm exec vitest run src/api/k8s.test.ts  # run a single test file
```

All tests and `tsc` must pass before committing.

## Architecture

```
src/
├── index.tsx                      # Registers sidebar, routes, detail sections, table columns
├── api/
│   ├── k8s.ts                     # Resource types; classification, status and formatting helpers
│   ├── daemons.ts                 # The one table of daemon roles; grouping and readiness of pods
│   ├── resources.ts               # KubeObject classes for the Rook custom resources
│   └── RookCephDataContext.tsx    # Provider with all data for the pages
├── components/
│   ├── *Page.tsx                  # One per sidebar entry
│   ├── ClusterStatusCard.tsx      # Health, health checks and capacity of one CephCluster
│   ├── VolumeDetails.tsx          # Shared by the PV, PVC and Volumes views
│   ├── {PVC,PV,CephPod}DetailSection.tsx  # Injected into Headlamp's detail pages
│   ├── common/                    # List page, dialog, tables, links, labels, error report
│   └── integrations/              # Columns for Headlamp's StorageClass and PV tables
└── test/                          # Fixtures and the harness that fakes the API server
```

## Data flow

`RookCephDataProvider` reads every list with Headlamp's `useList` hooks: built-in classes for StorageClasses, PVs, PVCs and pods, and the classes in `resources.ts` for the Rook kinds. Headlamp caches the lists, shares them between providers and watches them, so there is no refresh logic here. `unwrapKubeObject()` turns Headlamp's class instances into plain JSON at the boundary.

- A 404 means the CRD is not installed, so there are no such objects. Every other failure goes into `errors`; show it with `DataErrors` and never present it as an empty list.
- `clusterInstalled` is `null` when the clusters could not be listed.
- Pages consume data only through `useRookCephContext()`. The provider wraps each route in `index.tsx`.
- Detail sections do not use the provider. They work from the object they are given, plus at most one `useGet`.

## Code conventions

- Follow Headlamp's plugin development best practices wherever possible, and use what Headlamp ships before writing your own
- Functional React components only — no class components
- All imports from `@kinvolk/headlamp-plugin/lib` and `@kinvolk/headlamp-plugin/lib/CommonComponents`
- No additional UI libraries (no MUI direct imports, no Ant Design, etc.); only the test harness is exempt
- No hard-coded colours or CSS variables. Headlamp defines no `--mui-*` variables; its components apply the theme
- TypeScript strict mode — no `any`, use `unknown` + type guards at API boundaries
- This repository is public: no internal hostnames or cluster details, CI checks for `*.svc` names

## Testing

Tests run Headlamp's real components, hooks and themes; only the network is faked. Do not mock `@kinvolk/headlamp-plugin/lib` to fake data.

```tsx
const api = fakeApi(deployment, { '/api/v1/persistentvolumes': 403 }); // objects, failures by path
renderPage(<OverviewPage />);          // inside the data provider
renderInHeadlamp(<PVDetailSection />); // without it
expect(rowValue('Health')).toHaveTextContent('HEALTH_WARN');
expect(api.requests).toHaveLength(8);
```
