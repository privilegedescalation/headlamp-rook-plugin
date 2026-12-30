# Contributing

Contributions are welcome. Please open an issue before starting on a large change.

## Development setup

You need Node.js 22 or 24. The [pnpm](https://pnpm.io/) version is set in `package.json`, and Corepack installs it. npm would ignore the lockfile and the security overrides.

```bash
git clone https://github.com/farhoodlabs/headlamp-rook-plugin.git
cd headlamp-rook-plugin
corepack enable pnpm
pnpm install
pnpm start          # rebuilds on change and loads the plugin into a local Headlamp
```

## Before submitting

CI runs these, and all of them have to pass:

```bash
pnpm run tsc
pnpm run lint
pnpm run format:check
pnpm run test:coverage
pnpm run build
pnpm run audit:ci
```

## Conventions

- Follow Headlamp's [plugin development guide](https://headlamp.dev/docs/latest/development/plugins/). Use what Headlamp provides before writing your own.
- Function components only, and no `any`.
- Import from `@kinvolk/headlamp-plugin/lib` and `@kinvolk/headlamp-plugin/lib/CommonComponents`. Do not import Material UI or another component library directly.
- Pages get their data from `useRookCephContext()`.
- Add a line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md) for anything a user would notice.

## Tests

Tests render Headlamp's real components, list hooks and themes. Only the network is faked: `fakeApi()` in [src/test/harness.tsx](src/test/harness.tsx) serves the objects from [src/test/fixtures.ts](src/test/fixtures.ts).

```tsx
fakeApi(deployment, { '/api/v1/persistentvolumes': 403 });
renderPage(<OverviewPage />);
await screen.findByText(/You do not have permission/);
```

## Releasing

1. In `CHANGELOG.md`, turn "Unreleased" into a section for the new version and merge that to `main`.
2. Run the **Release** workflow with the version number. It tests and packages the plugin, tags it, creates the GitHub release and opens a pull request with the new ArtifactHub metadata.
3. Merge that pull request with a merge commit. ArtifactHub lists the version within about half an hour.

## Agent tooling: stale git push credential

If `git push`/`fetch` fails with "Password authentication is not supported",
the shared `credential.helper=store` cache is serving a stale, hourly-expiring
GitHub App installation token (`ghs_...`). Don't debug the cache — mint a
fresh token instead:

1. Re-derive an isolated `GH_CONFIG_DIR` (don't trust an inherited one) and
   generate a fresh installation token from `GITHUB_APP_ID` /
   `GITHUB_APP_INSTALLATION_ID` / `GITHUB_APP_PEM`.
2. Push over an `x-access-token:<fresh-token>@github.com/...` remote URL for
   that one operation rather than rewriting the shared `~/.git-credentials`
   file — the store is shared across agents/companies, so leave it alone.
3. Never print, log, or commit the token value.

## License

By contributing, you agree that your contributions are licensed under Apache-2.0.
