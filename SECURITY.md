# Security Policy

## Supported versions

Only the [latest release](https://github.com/farhoodlabs/headlamp-rook-plugin/releases/latest) gets security fixes.

## Reporting a vulnerability

Please [report it privately](https://github.com/farhoodlabs/headlamp-rook-plugin/security/advisories/new) instead of opening a public issue.

## Scope

The plugin is read-only: it does not modify any Kubernetes or Ceph resource. It talks only to the Kubernetes API, through Headlamp and with the permissions of the signed-in user, and stores nothing in the browser.
