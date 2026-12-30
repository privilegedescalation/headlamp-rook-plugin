/**
 * Types for the Kubernetes and Rook-Ceph resources this plugin reads, and helpers
 * for classifying and formatting them.
 *
 * Only the fields the plugin uses are typed, and all of them are optional where the
 * API server may omit them.
 */

export const ROOK_CEPH_NAMESPACE = 'rook-ceph';
export const ROOK_CEPH_API_GROUP = 'ceph.rook.io';
export const ROOK_CEPH_API_VERSION = 'v1';

/** Status values understood by Headlamp's StatusLabel. The empty string is neutral. */
export type Status = 'success' | 'warning' | 'error' | '';

// ---------------------------------------------------------------------------
// Kubernetes object shapes
// ---------------------------------------------------------------------------

export interface KubeObjectMeta {
  name: string;
  namespace?: string;
  creationTimestamp?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  uid?: string;
}

export interface KubeObject {
  apiVersion?: string;
  kind?: string;
  metadata: KubeObjectMeta;
}

/** Headlamp wraps API objects in classes that keep the raw JSON under `jsonData`. */
export function unwrapKubeObject(item: unknown): unknown {
  if (item && typeof item === 'object' && 'jsonData' in item) {
    const { jsonData } = item as { jsonData: unknown };
    if (jsonData && typeof jsonData === 'object') return jsonData;
  }
  return item;
}

/** Identifies an object within its kind. */
export function objectKey(item: KubeObject): string {
  return `${item.metadata.namespace ?? ''}/${item.metadata.name}`;
}

// ---------------------------------------------------------------------------
// Provisioners and CSI drivers
// ---------------------------------------------------------------------------

export type StorageType = 'rbd' | 'cephfs' | 'nfs' | 'bucket' | 'unknown';

const CSI_DRIVER = /^(.+)\.(rbd|cephfs|nfs)\.csi\.ceph\.com$/;
const BUCKET_PROVISIONER = /^(.+)\.ceph\.rook\.io\/bucket$/;

/**
 * Splits a Rook provisioner or CSI driver name into the operator namespace it is
 * prefixed with and the kind of storage it serves. Returns null for anything else.
 */
export function parseRookProvisioner(
  provisioner: string | undefined
): { namespace: string; type: StorageType } | null {
  if (!provisioner) return null;
  const csi = CSI_DRIVER.exec(provisioner);
  if (csi) return { namespace: csi[1], type: csi[2] as StorageType };
  const bucket = BUCKET_PROVISIONER.exec(provisioner);
  if (bucket) return { namespace: bucket[1], type: 'bucket' };
  return null;
}

export function isRookCephProvisioner(provisioner: string | undefined): boolean {
  return parseRookProvisioner(provisioner) !== null;
}

export function storageTypeOf(provisioner: string | undefined): StorageType {
  return parseRookProvisioner(provisioner)?.type ?? 'unknown';
}

const STORAGE_TYPE_LABELS: Record<StorageType, { long: string; short: string }> = {
  rbd: { long: 'Block (RBD)', short: 'RBD' },
  cephfs: { long: 'Filesystem (CephFS)', short: 'CephFS' },
  nfs: { long: 'Filesystem (NFS)', short: 'NFS' },
  bucket: { long: 'Object bucket', short: 'Bucket' },
  unknown: { long: 'Unknown', short: '—' },
};

export function formatStorageType(type: StorageType): string {
  return STORAGE_TYPE_LABELS[type].long;
}

/** Short form used in the "Protocol" column shared with other CSI plugins. */
export function formatProtocol(type: StorageType): string {
  return STORAGE_TYPE_LABELS[type].short;
}

// ---------------------------------------------------------------------------
// CephCluster
// ---------------------------------------------------------------------------

export interface CephHealthCheck {
  severity?: string;
  message?: string;
}

export interface CephClusterStatusCeph {
  health?: string;
  /** Health checks that are currently raised, keyed by their Ceph code. */
  details?: Record<string, CephHealthCheck>;
  lastChecked?: string;
  capacity?: {
    bytesAvailable?: number;
    bytesTotal?: number;
    bytesUsed?: number;
  };
}

export interface CephCluster extends KubeObject {
  spec?: {
    external?: { enable?: boolean };
    healthCheck?: { daemonHealth?: { status?: { disabled?: boolean; interval?: string } } };
  };
  status?: {
    phase?: string;
    message?: string;
    ceph?: CephClusterStatusCeph;
    storage?: { deviceClasses?: Array<{ name: string }> };
    version?: { image?: string; version?: string };
  };
}

export function isExternalCluster(cluster: CephCluster): boolean {
  return cluster.spec?.external?.enable === true;
}

export function healthToStatus(health: string | undefined): Status {
  switch (health) {
    case 'HEALTH_OK':
      return 'success';
    case 'HEALTH_WARN':
      return 'warning';
    case 'HEALTH_ERR':
      return 'error';
    default:
      return '';
  }
}

const HEALTH_ORDER: Status[] = ['error', 'warning', '', 'success'];

/** Orders clusters so that the ones needing attention come first. */
export function sortByHealth(clusters: CephCluster[]): CephCluster[] {
  const rank = (c: CephCluster) => HEALTH_ORDER.indexOf(healthToStatus(c.status?.ceph?.health));
  return [...clusters].sort((a, b) => rank(a) - rank(b) || (objectKey(a) < objectKey(b) ? -1 : 1));
}

const PHASE_STATUS: Record<string, Status> = {
  // Rook resources
  Ready: 'success',
  Connected: 'success',
  Created: 'success',
  Connecting: 'warning',
  Progressing: 'warning',
  Reconciling: 'warning',
  Updating: 'warning',
  Upgrading: 'warning',
  Deleting: 'warning',
  DeletionIsBlocked: 'warning',
  ReconcileStopped: 'warning',
  ReconcileFailed: 'error',
  Failure: 'error',
  // PersistentVolumes and claims
  Bound: 'success',
  Available: 'success',
  Pending: 'warning',
  Released: 'warning',
  Lost: 'error',
  Failed: 'error',
};

/** Maps a resource phase to a status. Phases this plugin does not know stay neutral. */
export function phaseToStatus(phase: string | undefined): Status {
  return (phase && PHASE_STATUS[phase]) || '';
}

// ---------------------------------------------------------------------------
// Pools, filesystems and object stores
// ---------------------------------------------------------------------------

export interface PoolSpec {
  failureDomain?: string;
  replicated?: { size?: number; requireSafeReplicaSize?: boolean };
  erasureCoded?: { codingChunks?: number; dataChunks?: number };
}

/** Rook's CRD defaults fill in `erasureCoded` with zeros on replicated pools. */
export function isErasureCoded(pool: PoolSpec | undefined): boolean {
  return (pool?.erasureCoded?.dataChunks ?? 0) > 0;
}

/** Describes how a pool protects its data, e.g. "3× replicated" or "EC 4+2". */
export function formatRedundancy(pool: PoolSpec | undefined): string {
  if (isErasureCoded(pool)) {
    return `EC ${pool?.erasureCoded?.dataChunks}+${pool?.erasureCoded?.codingChunks ?? 0}`;
  }
  const size = pool?.replicated?.size ?? 0;
  return size > 0 ? `${size}× replicated` : '—';
}

export interface CephBlockPool extends KubeObject {
  spec?: PoolSpec & { mirroring?: { enabled?: boolean } };
  status?: { phase?: string; info?: Record<string, string> };
}

export interface CephFilesystem extends KubeObject {
  spec?: {
    metadataPool?: PoolSpec;
    dataPools?: Array<PoolSpec & { name?: string }>;
    metadataServer?: { activeCount?: number; activeStandby?: boolean };
  };
  status?: { phase?: string; info?: Record<string, string> };
}

export interface CephObjectStore extends KubeObject {
  spec?: {
    metadataPool?: PoolSpec;
    dataPool?: PoolSpec;
    gateway?: {
      port?: number;
      securePort?: number;
      instances?: number;
      /** Set when the gateways run outside this cluster. */
      externalRgwEndpoints?: unknown[];
    };
  };
  status?: {
    phase?: string;
    info?: Record<string, string>;
    endpoints?: { insecure?: string[]; secure?: string[] };
  };
}

// ---------------------------------------------------------------------------
// StorageClasses
// ---------------------------------------------------------------------------

export interface RookCephStorageClass extends KubeObject {
  provisioner: string;
  reclaimPolicy?: string;
  volumeBindingMode?: string;
  allowVolumeExpansion?: boolean;
  parameters?: Record<string, string>;
}

export function isRookCephStorageClass(sc: unknown): sc is RookCephStorageClass {
  if (!sc || typeof sc !== 'object') return false;
  const { provisioner } = sc as { provisioner?: unknown };
  return typeof provisioner === 'string' && isRookCephProvisioner(provisioner);
}

/**
 * The backing store named by StorageClass parameters or CSI volume attributes. RBD
 * and dynamic CephFS volumes name a pool; bucket classes and statically provisioned
 * CephFS volumes do not, so those fall back to what they do name, labelled as such.
 */
export function backingStore(attributes: Record<string, string> | undefined): string | null {
  if (!attributes) return null;
  if (attributes['pool']) return attributes['pool'];
  if (attributes['objectStoreName']) return `${attributes['objectStoreName']} (object store)`;
  if (attributes['fsName']) return `${attributes['fsName']} (filesystem)`;
  return null;
}

// ---------------------------------------------------------------------------
// PersistentVolumes and claims
// ---------------------------------------------------------------------------

export interface PersistentVolumeSpec {
  csi?: {
    driver?: string;
    volumeHandle?: string;
    volumeAttributes?: Record<string, string>;
  };
  capacity?: { storage?: string };
  accessModes?: string[];
  persistentVolumeReclaimPolicy?: string;
  storageClassName?: string;
  claimRef?: { name: string; namespace: string; uid?: string };
}

export interface RookCephPersistentVolume extends KubeObject {
  spec: PersistentVolumeSpec;
  status?: { phase?: string };
}

export function isRookCephPersistentVolume(pv: unknown): pv is RookCephPersistentVolume {
  if (!pv || typeof pv !== 'object') return false;
  const driver = (pv as { spec?: PersistentVolumeSpec }).spec?.csi?.driver;
  return typeof driver === 'string' && isRookCephProvisioner(driver);
}

export interface PersistentVolumeClaim extends KubeObject {
  spec?: { storageClassName?: string; volumeName?: string };
  status?: { phase?: string };
}

/** The provisioner Kubernetes recorded on a claim, present before it is bound. */
export function claimProvisioner(pvc: PersistentVolumeClaim): string | undefined {
  const annotations = pvc.metadata.annotations ?? {};
  return (
    annotations['volume.kubernetes.io/storage-provisioner'] ??
    annotations['volume.beta.kubernetes.io/storage-provisioner']
  );
}

/**
 * Selects the claims backed by Rook-Ceph. A claim that is still Pending has no volume
 * yet, so the StorageClass and the recorded provisioner count as well as the volume.
 */
export function filterRookCephPVCs(
  pvcs: PersistentVolumeClaim[],
  storageClasses: RookCephStorageClass[],
  persistentVolumes: RookCephPersistentVolume[]
): PersistentVolumeClaim[] {
  const classNames = new Set(storageClasses.map(sc => sc.metadata.name));
  const volumes = new Map(persistentVolumes.map(pv => [pv.metadata.name, pv]));
  return pvcs.filter(pvc => {
    const name = pvc.spec?.volumeName;
    if (name) {
      const pv = volumes.get(name);
      if (!pv || pv.status?.phase === 'Released') return false;
      const ref = pv.spec.claimRef;
      return (
        !ref ||
        (ref.name === pvc.metadata.name &&
          ref.namespace === pvc.metadata.namespace &&
          (!ref.uid || !pvc.metadata.uid || ref.uid === pvc.metadata.uid))
      );
    }
    const provisioner = claimProvisioner(pvc);
    return provisioner
      ? isRookCephProvisioner(provisioner)
      : classNames.has(pvc.spec?.storageClassName ?? '');
  });
}

// ---------------------------------------------------------------------------
// Pods
// ---------------------------------------------------------------------------

export interface ContainerStatus {
  name: string;
  ready: boolean;
  restartCount: number;
  state?: {
    running?: { startedAt?: string };
    waiting?: { reason?: string };
    terminated?: { exitCode?: number; reason?: string };
  };
}

export interface RookCephPod extends KubeObject {
  spec?: { nodeName?: string };
  status?: {
    phase?: string;
    conditions?: Array<{ type: string; status: string }>;
    containerStatuses?: ContainerStatus[];
  };
}

export function isPodReady(pod: RookCephPod): boolean {
  return pod.status?.conditions?.some(c => c.type === 'Ready' && c.status === 'True') ?? false;
}

/** Completed job pods are never "ready", but that is not a problem. */
export function podStatus(pod: RookCephPod): Status {
  if (pod.metadata.labels?.app === 'rook-ceph-osd-prepare') {
    return pod.status?.phase === 'Succeeded'
      ? 'success'
      : pod.status?.phase === 'Failed'
      ? 'error'
      : 'warning';
  }
  if (isPodReady(pod) || pod.status?.phase === 'Succeeded') return 'success';
  return pod.status?.phase === 'Pending' ? 'warning' : 'error';
}

export function getPodRestarts(pod: RookCephPod): number {
  return pod.status?.containerStatuses?.reduce((sum, c) => sum + c.restartCount, 0) ?? 0;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function formatAge(timestamp: string | undefined): string {
  const created = timestamp ? new Date(timestamp).getTime() : NaN;
  if (Number.isNaN(created)) return 'unknown';
  // Clock skew can put a fresh object slightly in the future.
  const secs = Math.max(0, Math.floor((Date.now() - created) / 1000));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

const ACCESS_MODE_ABBREV: Record<string, string> = {
  ReadWriteOnce: 'RWO',
  ReadWriteMany: 'RWX',
  ReadOnlyMany: 'ROX',
  ReadWriteOncePod: 'RWOP',
};

export function formatAccessModes(modes: string[] | undefined): string {
  if (!modes || modes.length === 0) return '—';
  return modes.map(m => ACCESS_MODE_ABBREV[m] ?? m).join(', ');
}

const BYTE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return unit === 0 ? `${value} B` : `${value.toFixed(1)} ${BYTE_UNITS[unit]}`;
}

const QUANTITY = /^(\d+(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+)|([KMGTPE]i|[numkMGTPE]))?$/;
const QUANTITY_SUFFIX: Record<string, number> = {
  n: 1e-9,
  u: 1e-6,
  m: 1e-3,
  k: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
  P: 1e15,
  E: 1e18,
  Ki: 1024,
  Mi: 1024 ** 2,
  Gi: 1024 ** 3,
  Ti: 1024 ** 4,
  Pi: 1024 ** 5,
  Ei: 1024 ** 6,
};

/** Parses a Kubernetes storage quantity. Returns 0 for input that is not one. */
export function parseStorageToBytes(quantity: string | undefined): number {
  const match = QUANTITY.exec(quantity?.trim() ?? '');
  if (!match) return 0;
  const [, number, exponent, suffix] = match;
  const multiplier = exponent ? 10 ** Number(exponent) : suffix ? QUANTITY_SUFFIX[suffix] : 1;
  return Number(number) * multiplier;
}
