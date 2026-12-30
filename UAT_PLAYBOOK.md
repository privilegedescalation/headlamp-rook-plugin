# UAT Playbook — headlamp-rook-plugin

This document defines the browser-based validation steps for the Rook-Ceph Headlamp plugin. Run through these steps before a release, once in Headlamp's dark theme and once in the light one.

## Prerequisites

- Headlamp is running with the rook plugin loaded.
- A Rook-Ceph cluster is accessible (or test data is stubbed).
- You are logged in to Headlamp and can see the sidebar.

Sign in with a test viewer using your deployment's approved method. Follow the read-only permissions in the [README](README.md). Use synthetic data for public examples and screenshots. Never include session data, real cluster names, addresses or object identifiers.

## 1. Top Navigation Bar

### 1.1 AppBarClusterBadge — removed (PRI-1993)

The cluster health badge that previously appeared in the Headlamp top navigation bar has been removed.

**Steps:**
1. Open Headlamp in a browser.
2. Inspect the top navigation bar.

**Expected:** No cluster-health badge appears in the top nav. The nav bar shows only the standard Headlamp controls (no extra Rook-Ceph badge or chip).

**Regression check:** If a badge, chip, or additional icon labeled with cluster health appears in the top nav, this is a regression.

## 2. Sidebar Navigation

**Steps:**
1. Confirm the Rook-Ceph section appears in the sidebar with all expected entries.

**Expected entries:**
- Overview
- Block Pools
- Storage Classes
- Volumes
- Pods
- Filesystems
- Object Stores

The browser tab shows a readable title on each page, such as "Rook Block Pools".

## 3. Overview Page

1. Click **Overview**.
2. Compare the health with `kubectl get cephclusters -A`.

**Expected:**
- Health, phase, Ceph version and "Health Last Checked" are shown. With `HEALTH_WARN` or `HEALTH_ERR`, "Health Checks" lists each check with its message.
- The filled part of the capacity bar matches the "Used" percentage.
- "Daemon Health" lists every daemon the cluster runs. Daemons that should be there but are not say "None found", or "Not running" for the operator.
- Claims that are not bound appear under "Attention: Claims Not Bound".

## 4. List Pages

For each of **Block Pools**, **Filesystems**, **Object Stores**, **Storage Classes** and **Volumes**:

1. Check that the number in the heading matches `kubectl`.
2. Sort by a column, and search for a name.
3. Click a name. The details open in a dialog that is readable in the current theme.
4. Press Escape. The dialog closes, and focus is back on the name.
5. Open the details again and follow a link in them. Headlamp's own page for that object opens.

**Expected:**
- Pools show their redundancy, "3× replicated" or "EC 4+2". Replicated pools show no erasure coding values.
- Storage Classes include object bucket classes.
- Volumes without a pool name their filesystem instead.

## 5. Pods Page

1. Click **Pods**.

**Expected:** pods are grouped by daemon, including MDS, RGW and the CSI node plugins. OSDs are in numeric order. Pod and node names are links. No pods other than Rook's are shown.

## 6. Additions to Headlamp's Pages

1. **Storage → Storage Classes** and **Storage → Persistent Volumes** have the "Protocol" and "Pool" columns, with "—" for rows of other drivers.
2. Details of a bound Rook claim and of its volume show the driver, pool and volume handle.
3. Details of a claim that uses another provisioner show no Rook section.
4. Details of a Rook pod name its daemon.

## 7. Missing Permissions

1. Sign in as a user who may not list `cephclusters`.

**Expected:** the Overview says which resource could not be read. It does not say that Rook is not installed.

## 8. Scope and recovery

- With two clusters containing identically named volumes, switch clusters. Verify the detail, claim and native links all belong to the chosen cluster.
- Open a pool in a test fixture and simulate a watch update, deletion and replacement. Only the update should appear in the original dialog.
- Check a stale report, a denied volume list and an unreadable pod namespace. Confirm the remaining data is usable. Use **Reload Rook data** to recover from a dropped watch.
- Check **Copy endpoint** with a synthetic address. Check Spanish headings on a host with plugin translations enabled.

## Pass / Fail Criteria

- **Pass:** All sections above render without console errors or blank panels, and no AppBarClusterBadge appears in the top nav.
- **Fail:** Any section shows an error, blank panel, or the removed badge re-appears in the top nav.
