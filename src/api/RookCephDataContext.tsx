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
  pending: ResourceName[];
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
 * prefixes its provisioner names. Also check the default until a provisioner is known.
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
  if (!storageClasses.length) namespaces.add(ROOK_CEPH_NAMESPACE);
  return [...namespaces].sort();
}

const discovery: ResourceName[] = [
  'cephclusters',
  'storageclasses',
  'cephfilesystems',
  'cephobjectstores',
  'pods',
];
const routes = {
  overview: ['cephblockpools', 'persistentvolumes', 'persistentvolumeclaims', ...discovery],
  pods: discovery,
  pools: ['cephblockpools'],
  filesystems: ['cephfilesystems'],
  stores: ['cephobjectstores'],
  classes: ['storageclasses', 'persistentvolumes'],
  volumes: ['persistentvolumes'],
} satisfies Record<string, ResourceName[]>;
export type PageScope = keyof typeof routes;

type Lists = Partial<Record<ResourceName, LoadedList<unknown>>>;
type ProviderProps = React.PropsWithChildren<{ scope?: PageScope }>;

export function RookCephDataProvider({ scope = 'overview', children }: ProviderProps) {
  return (
    <ClusterScope>
      <ReadLists key={scope} names={routes[scope]} lists={{}}>
        {children}
      </ReadLists>
    </ClusterScope>
  );
}

const classes = {
  cephclusters: CephClusterResource,
  cephblockpools: CephBlockPoolResource,
  cephfilesystems: CephFilesystemResource,
  cephobjectstores: CephObjectStoreResource,
  storageclasses: K8s.ResourceClasses.StorageClass,
  persistentvolumes: K8s.ResourceClasses.PersistentVolume,
  persistentvolumeclaims: K8s.ResourceClasses.PersistentVolumeClaim,
};
type ReadProps = React.PropsWithChildren<{ names: ResourceName[]; lists: Lists }>;

/** One stable hook per component. Requests start together, except for pods which need discovery. */
function ReadLists({ names, lists, children }: ReadProps) {
  const name = names[0];
  if (!name) return <Results lists={lists}>{children}</Results>;
  if (name === 'pods') return <ReadPods {...{ lists, names }}>{children}</ReadPods>;
  return (
    <ReadResource key={name} name={name} names={names} lists={lists}>
      {children}
    </ReadResource>
  );
}
function ReadResource({
  name,
  names,
  lists,
  children,
}: ReadProps & { name: keyof typeof classes }) {
  const cluster = useSourceCluster();
  const Source = classes[name];
  const list = useLoadedList(name, Source.useList({ cluster }));
  return (
    <ReadLists names={names.slice(1)} lists={{ ...lists, [name]: list }}>
      {children}
    </ReadLists>
  );
}
function ReadPods({ lists, names, children }: ReadProps) {
  const cluster = useSourceCluster();
  const waiting = lists.cephclusters?.loading || lists.storageclasses?.loading;
  const requested = rookNamespaces(
    lists.cephclusters?.items as CephCluster[],
    lists.storageclasses?.items.filter(isRookCephStorageClass) ?? []
  );
  const allowed = K8s.cluster?.getAllowedNamespaces?.(cluster) ?? [];
  const namespaces = requested.filter(ns => !allowed.length || allowed.includes(ns));
  const excluded: ResourceError[] = requested
    .filter(ns => !namespaces.includes(ns))
    .map(namespace => ({
      resource: 'pods',
      namespace,
      message: 'Outside the allowed namespaces in Headlamp',
    }));
  // The SDK interprets an empty namespace array as a cluster-wide request.
  if (waiting || !namespaces.length)
    return (
      <ReadLists
        names={names.slice(1)}
        lists={{
          ...lists,
          pods: { loading: !!waiting, items: [], errors: waiting ? [] : excluded },
        }}
      >
        {children}
      </ReadLists>
    );
  return <NamespacedPods {...{ names, lists, namespaces, excluded }}>{children}</NamespacedPods>;
}
function NamespacedPods({
  names,
  lists,
  namespaces,
  excluded,
  children,
}: ReadProps & { namespaces: string[]; excluded: ResourceError[] }) {
  const cluster = useSourceCluster();
  const pods = useLoadedList(
    'pods',
    K8s.ResourceClasses.Pod.useList({ cluster, namespace: namespaces })
  );
  return (
    <ReadLists
      names={names.slice(1)}
      lists={{ ...lists, pods: { ...pods, errors: [...pods.errors, ...excluded] } }}
    >
      {children}
    </ReadLists>
  );
}

function Results({ lists, children }: React.PropsWithChildren<{ lists: Lists }>) {
  const cephClusters = sortByHealth((lists.cephclusters?.items ?? []) as CephCluster[]);
  const filesystems = (lists.cephfilesystems?.items ?? []) as CephFilesystem[];
  const objectStores = (lists.cephobjectstores?.items ?? []) as CephObjectStore[];
  const storageClasses = useMemo(
    () => lists.storageclasses?.items.filter(isRookCephStorageClass) ?? [],
    [lists.storageclasses?.items]
  );
  const persistentVolumes = useMemo(
    () => lists.persistentvolumes?.items.filter(isRookCephPersistentVolume) ?? [],
    [lists.persistentvolumes?.items]
  );
  const persistentVolumeClaims = useMemo(
    () =>
      filterRookCephPVCs(
        (lists.persistentvolumeclaims?.items ?? []) as PersistentVolumeClaim[],
        storageClasses,
        persistentVolumes
      ),
    [lists.persistentvolumeclaims?.items, storageClasses, persistentVolumes]
  );
  const errors = Object.values(lists).flatMap(list => list.errors);
  const pending = (Object.keys(lists) as ResourceName[]).filter(name => lists[name]?.loading);
  const groups =
    !lists.pods || pending.some(name => discovery.includes(name))
      ? []
      : deploymentDaemons(
          { cephClusters, filesystems, objectStores, storageClasses },
          lists.pods.items as RookCephPod[],
          new Set(lists.pods.errors.map(e => e.namespace ?? '*')),
          errors.some(e => discovery.includes(e.resource))
        );
  const value: RookCephContextValue = {
    clusterInstalled:
      !lists.cephclusters || lists.cephclusters.loading || lists.cephclusters.errors.length
        ? null
        : cephClusters.length > 0,
    cephClusters,
    blockPools: (lists.cephblockpools?.items ?? []) as CephBlockPool[],
    filesystems,
    objectStores,
    storageClasses,
    persistentVolumes,
    persistentVolumeClaims,
    daemonGroups: groups,
    loading: pending.length > 0,
    pending,
    errors,
  };
  return <RookCephContext.Provider value={value}>{children}</RookCephContext.Provider>;
}
