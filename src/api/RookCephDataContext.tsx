/**
 * RookCephDataContext — shared data provider for the plugin's pages.
 *
 * Everything is read through Headlamp's `useList` hooks, which cache each list, share
 * it between mounted providers and keep it current with a watch. The context value is
 * the raw JSON of those objects, filtered to what belongs to Rook-Ceph.
 */

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import React, { createContext, useContext, useMemo } from 'react';
import { ClusterScope, useSourceCluster } from './ClusterScope';
import { DaemonGroup, deploymentDaemons } from './daemons';
import {
  CephBlockPool,
  CephCluster,
  CephFilesystem,
  CephObjectStore,
  filterRookCephPVCs,
  isRookCephPersistentVolume,
  isRookCephStorageClass,
  parseRookProvisioner,
  PersistentVolumeClaim,
  ROOK_CEPH_NAMESPACE,
  RookCephPersistentVolume,
  RookCephPod,
  RookCephStorageClass,
  sortByHealth,
  unwrapKubeObject,
} from './k8s';
import {
  CephBlockPoolResource,
  CephClusterResource,
  CephFilesystemResource,
  CephObjectStoreResource,
} from './resources';

/** The lists the provider loads, named as in Kubernetes RBAC rules. */
export type ResourceName =
  | 'cephclusters'
  | 'cephblockpools'
  | 'cephfilesystems'
  | 'cephobjectstores'
  | 'storageclasses'
  | 'persistentvolumes'
  | 'persistentvolumeclaims'
  | 'pods';

export interface ResourceError {
  resource: ResourceName;
  namespace?: string;
  /** HTTP status, when the API server answered. */
  status?: number;
  message: string;
}

export interface RookCephContextValue {
  /** Whether a CephCluster exists, or null when that could not be determined. */
  clusterInstalled: boolean | null;
  /** Ordered with the clusters that need attention first. */
  cephClusters: CephCluster[];
  blockPools: CephBlockPool[];
  filesystems: CephFilesystem[];
  objectStores: CephObjectStore[];
  storageClasses: RookCephStorageClass[];
  persistentVolumes: RookCephPersistentVolume[];
  persistentVolumeClaims: PersistentVolumeClaim[];
  daemonGroups: DaemonGroup[];
  /** True until every list has either loaded or failed. */
  loading: boolean;
  errors: ResourceError[];
}

const RookCephContext = createContext<RookCephContextValue | null>(null);

export function useRookCephContext(): RookCephContextValue {
  const ctx = useContext(RookCephContext);
  if (!ctx) {
    throw new Error('useRookCephContext must be used within a RookCephDataProvider');
  }
  return ctx;
}

interface LoadedList<T> {
  items: T[];
  loading: boolean;
  errors: ResourceError[];
}

/** Turns the result of a `useList` hook into unwrapped, typed items. */
function useLoadedList<T>(
  resource: ResourceName,
  result: [unknown[] | null, Partial<ResourceError> | null] & {
    errors?: Partial<ResourceError>[] | null;
    isLoading?: boolean;
  }
): LoadedList<T> {
  const [items, error] = result;
  const unwrapped = useMemo(() => (items ?? []).map(unwrapKubeObject) as T[], [items]);
  const failures = result.errors?.length ? result.errors : error ? [error] : [];
  const errors = failures
    .filter(e => !(resource.startsWith('ceph') && e.status === 404 && !e.namespace))
    .map(e => ({
      resource,
      status: e.status,
      namespace: e.namespace,
      message: e.message || 'Unknown error',
    }));
  return { items: unwrapped, loading: result.isLoading || (items === null && !error), errors };
}

/**
 * The namespaces Rook runs in: where the clusters are, plus the operator namespace that
 * prefixes its provisioner names. The default applies until either is known.
 */
export function rookNamespaces(
  cephClusters: CephCluster[],
  storageClasses: RookCephStorageClass[]
): string[] {
  const namespaces = new Set<string>();
  for (const { metadata } of cephClusters) {
    if (metadata.namespace) namespaces.add(metadata.namespace);
  }
  for (const { provisioner } of storageClasses) {
    const parsed = parseRookProvisioner(provisioner);
    if (parsed) namespaces.add(parsed.namespace);
  }
  return namespaces.size > 0 ? [...namespaces].sort() : [ROOK_CEPH_NAMESPACE];
}

export function RookCephDataProvider({ children }: { children: React.ReactNode }) {
  return (
    <ClusterScope>
      <ClusterData>{children}</ClusterData>
    </ClusterScope>
  );
}
function ClusterData({ children }: React.PropsWithChildren) {
  const cluster = useSourceCluster();
  const { StorageClass, PersistentVolume, PersistentVolumeClaim: Claim, Pod } = K8s.ResourceClasses;

  const clusters = useLoadedList<CephCluster>(
    'cephclusters',
    CephClusterResource.useList({ cluster })
  );
  const blockPools = useLoadedList<CephBlockPool>(
    'cephblockpools',
    CephBlockPoolResource.useList({ cluster })
  );
  const filesystems = useLoadedList<CephFilesystem>(
    'cephfilesystems',
    CephFilesystemResource.useList({ cluster })
  );
  const objectStores = useLoadedList<CephObjectStore>(
    'cephobjectstores',
    CephObjectStoreResource.useList({ cluster })
  );
  const allClasses = useLoadedList<unknown>('storageclasses', StorageClass.useList({ cluster }));
  const allVolumes = useLoadedList<unknown>(
    'persistentvolumes',
    PersistentVolume.useList({ cluster })
  );
  const allClaims = useLoadedList<PersistentVolumeClaim>(
    'persistentvolumeclaims',
    Claim.useList({ cluster })
  );

  const storageClasses = useMemo(
    () => allClasses.items.filter(isRookCephStorageClass),
    [allClasses.items]
  );
  const persistentVolumes = useMemo(
    () => allVolumes.items.filter(isRookCephPersistentVolume),
    [allVolumes.items]
  );
  const persistentVolumeClaims = useMemo(
    () => filterRookCephPVCs(allClaims.items, storageClasses, persistentVolumes),
    [allClaims.items, storageClasses, persistentVolumes]
  );

  const namespaces = useMemo(
    () => rookNamespaces(clusters.items, storageClasses),
    [clusters.items, storageClasses]
  );
  const pods = useLoadedList<RookCephPod>('pods', Pod.useList({ cluster, namespace: namespaces }));

  const lists: LoadedList<unknown>[] = [
    clusters,
    blockPools,
    filesystems,
    objectStores,
    allClasses,
    allVolumes,
    allClaims,
    pods,
  ];
  const errors = lists.flatMap(list => list.errors);
  const daemonErrors = errors.filter(
    e => !['persistentvolumes', 'persistentvolumeclaims', 'cephblockpools'].includes(e.resource)
  );
  const groups = deploymentDaemons(
    {
      cephClusters: clusters.items,
      filesystems: filesystems.items,
      objectStores: objectStores.items,
      storageClasses,
    },
    pods.items,
    new Set(pods.errors.map(e => e.namespace ?? '*')),
    daemonErrors.length > 0
  );

  // Not memoized: this component only renders again when one of the lists changed.
  const value: RookCephContextValue = {
    clusterInstalled: clusters.errors.length ? null : clusters.items.length > 0,
    cephClusters: sortByHealth(clusters.items),
    blockPools: blockPools.items,
    filesystems: filesystems.items,
    objectStores: objectStores.items,
    storageClasses,
    persistentVolumes,
    persistentVolumeClaims,
    // Without the pod list, "none found" would be a guess.
    daemonGroups: groups,
    loading: lists.some(list => list.loading),
    errors,
  };

  return <RookCephContext.Provider value={value}>{children}</RookCephContext.Provider>;
}
