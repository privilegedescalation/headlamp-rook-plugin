# Headlamp Rook Plugin

[![Artifact Hub](https://img.shields.io/endpoint?url=https://artifacthub.io/badge/repository/headlamp-rook)](https://artifacthub.io/packages/headlamp/headlamp-rook/headlamp-rook-plugin)
[![CI](https://github.com/farhoodlabs/headlamp-rook-plugin/actions/workflows/ci.yaml/badge.svg)](https://github.com/farhoodlabs/headlamp-rook-plugin/actions/workflows/ci.yaml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

A [Headlamp](https://headlamp.dev/) plugin that shows the health, storage resources and CSI drivers of a [Rook-Ceph](https://rook.io/) deployment. The plugin has read-only access.

## What it adds

A **Rook** section in the sidebar:

| Page | Shows |
| --- | --- |
| Overview | Cluster health with the Ceph health checks behind it, capacity, daemon health, claims that are not bound, and a summary of all storage resources |
| Block Pools | `CephBlockPool` resources with phase, redundancy, failure domain and mirroring |
| Filesystems | `CephFilesystem` resources with their metadata servers and pools |
| Object Stores | `CephObjectStore` resources with their gateways and endpoints |
| Storage Classes | StorageClasses with a Rook provisioner: RBD, CephFS, NFS and object buckets |
| Volumes | PersistentVolumes with a Rook CSI driver |
| Pods | Every Rook-Ceph daemon, grouped by role, including which expected ones are missing |

Additions to Headlamp's own pages:

- **Storage Classes** and **Persistent Volumes** tables get *Protocol* and *Pool* columns, and *Cluster* for StorageClasses. Other CSI plugins use the same column names, so a mixed cluster shares them.
- **PersistentVolumeClaim** and **PersistentVolume** details show the driver, pool, volume handle and CSI attributes.
- **Pod** details show which Ceph daemon the pod runs.

## Requirements

- Headlamp 0.26 or later
- Rook 1.12 or later, in any namespace

Clusters are found by their `CephCluster` resource. External clusters are supported. When multiple Kubernetes clusters are selected, choose the one to inspect at the top of the page. The plugin scopes links and details to that cluster.

### Reading health and storage

The Overview distinguishes the last reported Ceph health and capacity from pod readiness. It updates the age locally every 15 seconds and flags a report older than the greater of five minutes or three configured status intervals. A stale report alone does not establish an outage. Hover over the age for the timestamp.

The Pods page checks the Ceph namespaces and operator prefixes found in storage classes. Before there is a class it also checks `rook-ceph`. A custom operator namespace can be unknown until discovery succeeds. Operator and CSI services may be shared across namespaces. Denied lists are marked and affected totals are unavailable.

Headlamp manages API watches. Some versions only log a broken watch to the browser console. If updates appear to stop, use **Reload Rook data** to reload the page and start fresh watches. This resets table filters and the in-page cluster selection.

## Installing

In Headlamp, open the Plugin Catalog and install **Rook Plugin**. The catalog lists only official plugins by default, so turn off "Only official plugins" in its settings first.

To install it by hand, unpack the archive from the [latest release](https://github.com/farhoodlabs/headlamp-rook-plugin/releases/latest) into Headlamp's plugin directory. See Headlamp's guide to [deploying plugins](https://headlamp.dev/docs/latest/development/plugins/building).

### Permissions

The plugin acts with the permissions of the user who is signed in to Headlamp. It needs to read these resources:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: headlamp-rook-reader
rules:
  - apiGroups: ["ceph.rook.io"]
    resources: ["cephclusters", "cephblockpools", "cephfilesystems", "cephobjectstores"]
    verbs: ["get", "list", "watch"]
  - apiGroups: ["storage.k8s.io"]
    resources: ["storageclasses"]
    verbs: ["get", "list", "watch"]
  - apiGroups: [""]
    resources: ["persistentvolumes", "persistentvolumeclaims"]
    verbs: ["get", "list", "watch"]
```

Reading pods is only needed in the namespaces Rook runs in, so a RoleBinding there is enough:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: headlamp-rook-pods
  namespace: rook-ceph
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "watch"]
```

For namespace-restricted viewers, configure Headlamp's allowed namespaces to match their RoleBindings. StorageClasses and PersistentVolumes are cluster-scoped. Claim totals cover visible namespaces. Individual list pages request only their own data.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| No **Rook** entry in the sidebar | The plugin is not installed, or the page needs a hard refresh |
| "No visible CephCluster" | Check the selected cluster, allowed namespaces and whether a CephCluster exists. An operator can run before a cluster is created |
| "Some data could not be loaded" | The named resource could not be read. Check the permissions above |
| No Rook values in the StorageClass columns | The provisioner is not Rook's. It should end in `.rbd.csi.ceph.com`, `.cephfs.csi.ceph.com`, `.nfs.csi.ceph.com` or `.ceph.rook.io/bucket` |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development setup and how releases are made, and [docs/architecture/adr](docs/architecture/adr/README.md) for the design decisions.

## Support the project

[Farhood Labs sponsorship and ways to help](https://github.com/farhoodlabs/.github/blob/main/SPONSORSHIP.md)

## License

[Apache-2.0](LICENSE)
