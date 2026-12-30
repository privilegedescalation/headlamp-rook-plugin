/** Kubernetes objects of a small Rook-Ceph deployment, shaped like the API returns them. */

import {
  CephBlockPool,
  CephCluster,
  CephFilesystem,
  CephObjectStore,
  PersistentVolumeClaim,
  RookCephPersistentVolume,
  RookCephPod,
  RookCephStorageClass,
} from '../api/k8s';

const TIB = 1024 ** 4;

export function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
}

function meta(name: string, namespace?: string, age = 30) {
  return { name, namespace, uid: `${namespace}-${name}`, creationTimestamp: daysAgo(age) };
}

export const cluster: CephCluster = {
  metadata: meta('rook-ceph', 'rook-ceph', 100),
  status: {
    phase: 'Ready',
    message: 'Cluster created successfully',
    version: { version: '20.2.0-0' },
    storage: { deviceClasses: [{ name: 'hdd' }, { name: 'ssd' }] },
    ceph: {
      health: 'HEALTH_WARN',
      lastChecked: new Date().toISOString(),
      details: {
        OSD_NEARFULL: { severity: 'HEALTH_WARN', message: '1 nearfull osd(s)' },
      },
      capacity: { bytesTotal: 100 * TIB, bytesUsed: 30 * TIB, bytesAvailable: 70 * TIB },
    },
  },
};

export const replicatedPool: CephBlockPool = {
  metadata: meta('replicated-pool', 'rook-ceph'),
  spec: {
    failureDomain: 'host',
    replicated: { size: 3, requireSafeReplicaSize: true },
    // What the CRD defaults leave on a replicated pool
    erasureCoded: { codingChunks: 0, dataChunks: 0 },
  },
  status: { phase: 'Ready', info: { type: 'Replicated' } },
};

export const erasureCodedPool: CephBlockPool = {
  metadata: meta('ec-pool', 'rook-ceph'),
  spec: {
    failureDomain: 'osd',
    replicated: { size: 0 },
    erasureCoded: { codingChunks: 2, dataChunks: 4 },
  },
  status: { phase: 'Failure' },
};

export const filesystem: CephFilesystem = {
  metadata: meta('shared-fs', 'rook-ceph'),
  spec: {
    metadataPool: { replicated: { size: 3 } },
    dataPools: [
      { name: 'default', replicated: { size: 3 } },
      { name: 'media', erasureCoded: { codingChunks: 2, dataChunks: 3 } },
    ],
    metadataServer: { activeCount: 1, activeStandby: true },
  },
  status: { phase: 'Ready' },
};

export const objectStore: CephObjectStore = {
  metadata: meta('objects', 'rook-ceph'),
  spec: {
    metadataPool: { replicated: { size: 3 } },
    dataPool: { erasureCoded: { codingChunks: 1, dataChunks: 2 } },
    gateway: { port: 80, securePort: 443, instances: 2 },
  },
  status: {
    phase: 'Connected',
    endpoints: { insecure: ['http://objects.example.com:80'], secure: [] },
  },
};

export const blockClass: RookCephStorageClass = {
  metadata: meta('ceph-block'),
  provisioner: 'rook-ceph.rbd.csi.ceph.com',
  parameters: { pool: 'replicated-pool', clusterID: 'rook-ceph' },
  reclaimPolicy: 'Delete',
  volumeBindingMode: 'Immediate',
  allowVolumeExpansion: true,
};

export const filesystemClass: RookCephStorageClass = {
  metadata: meta('ceph-fs'),
  provisioner: 'rook-ceph.cephfs.csi.ceph.com',
  parameters: { fsName: 'shared-fs', pool: 'shared-fs-default', clusterID: 'rook-ceph' },
  reclaimPolicy: 'Delete',
};

export const bucketClass: RookCephStorageClass = {
  metadata: meta('ceph-bucket'),
  provisioner: 'rook-ceph.ceph.rook.io/bucket',
  parameters: { objectStoreName: 'objects', objectStoreNamespace: 'rook-ceph' },
  reclaimPolicy: 'Delete',
};

export const otherClass = { metadata: meta('local-path'), provisioner: 'rancher.io/local-path' };

export const blockVolume: RookCephPersistentVolume = {
  metadata: meta('pvc-block'),
  spec: {
    capacity: { storage: '10Gi' },
    accessModes: ['ReadWriteOnce'],
    persistentVolumeReclaimPolicy: 'Delete',
    storageClassName: 'ceph-block',
    claimRef: { namespace: 'apps', name: 'database' },
    csi: {
      driver: 'rook-ceph.rbd.csi.ceph.com',
      volumeHandle: 'handle-block',
      volumeAttributes: { pool: 'replicated-pool', imageName: 'csi-vol-1' },
    },
  },
  status: { phase: 'Bound' },
};

/** Created by hand: no StorageClass and no pool attribute. */
export const staticVolume: RookCephPersistentVolume = {
  metadata: meta('static-media'),
  spec: {
    capacity: { storage: '2Ti' },
    accessModes: ['ReadWriteMany'],
    persistentVolumeReclaimPolicy: 'Retain',
    claimRef: { namespace: 'apps', name: 'media' },
    csi: {
      driver: 'rook-ceph.cephfs.csi.ceph.com',
      volumeHandle: 'handle-static',
      volumeAttributes: { fsName: 'shared-fs', rootPath: '/media', staticVolume: 'true' },
    },
  },
  status: { phase: 'Bound' },
};

export const otherVolume = {
  metadata: meta('pvc-other'),
  spec: {
    storageClassName: 'local-path',
    claimRef: { namespace: 'apps', name: 'cache' },
    csi: { driver: 'example.com/other' },
  },
  status: { phase: 'Bound' },
};

export const boundClaim: PersistentVolumeClaim = {
  metadata: meta('database', 'apps'),
  spec: { storageClassName: 'ceph-block', volumeName: 'pvc-block' },
  status: { phase: 'Bound' },
};

export const staticClaim: PersistentVolumeClaim = {
  metadata: meta('media', 'apps'),
  spec: { storageClassName: '', volumeName: 'static-media' },
  status: { phase: 'Bound' },
};

export const pendingClaim: PersistentVolumeClaim = {
  metadata: {
    ...meta('stuck', 'apps', 1),
    annotations: { 'volume.kubernetes.io/storage-provisioner': 'rook-ceph.rbd.csi.ceph.com' },
  },
  spec: { storageClassName: 'ceph-block' },
  status: { phase: 'Pending' },
};

export const otherClaim: PersistentVolumeClaim = {
  metadata: {
    ...meta('cache', 'apps'),
    annotations: { 'volume.kubernetes.io/storage-provisioner': 'rancher.io/local-path' },
  },
  spec: { storageClassName: 'local-path', volumeName: 'pvc-other' },
  status: { phase: 'Bound' },
};

export function pod(
  name: string,
  labels: Record<string, string>,
  { ready = true, phase = 'Running', namespace = 'rook-ceph', restarts = 0 } = {}
): RookCephPod {
  return {
    metadata: { ...meta(name, namespace), labels },
    spec: { nodeName: 'node-a' },
    status: {
      phase,
      conditions: [{ type: 'Ready', status: ready ? 'True' : 'False' }],
      containerStatuses: [
        { name: 'main', ready, restartCount: restarts, state: { running: { startedAt: '' } } },
      ],
    },
  };
}

function osd(id: number): RookCephPod {
  return pod(`rook-ceph-osd-${id}`, {
    app: 'rook-ceph-osd',
    osd: String(id),
    'device-class': 'ssd',
  });
}

/** Everything a cluster with block, file and object storage runs, bar the operator. */
export const pods: RookCephPod[] = [
  ...['a', 'b', 'c'].map(id => pod(`rook-ceph-mon-${id}`, { app: 'rook-ceph-mon' })),
  pod('rook-ceph-mgr-a', { app: 'rook-ceph-mgr' }),
  // Named so that sorting by name would put 10 before 2
  ...[10, 2, 0].map(osd),
  pod('rook-ceph-mds-shared-fs-a', { app: 'rook-ceph-mds' }),
  pod('rook-ceph-rgw-objects-a', { app: 'rook-ceph-rgw' }, { ready: false, restarts: 7 }),
  pod('rbd-ctrl', { app: 'rook-ceph.rbd.csi.ceph.com-ctrlplugin' }),
  pod('rbd-node', { app: 'rook-ceph.rbd.csi.ceph.com-nodeplugin' }),
  pod('cephfs-ctrl', { app: 'rook-ceph.cephfs.csi.ceph.com-ctrlplugin' }),
  pod('cephfs-node', { app: 'rook-ceph.cephfs.csi.ceph.com-nodeplugin' }),
  pod('csi-op', { 'control-plane': 'ceph-csi-op-controller-manager' }),
  pod('prepare', { app: 'rook-ceph-osd-prepare' }, { ready: false, phase: 'Succeeded' }),
  pod('unrelated', { app: 'something-else' }),
];

/** API responses by path, relative to the cluster. */
export type ApiObjects = Record<string, unknown[]>;

export const CEPH_API = '/apis/ceph.rook.io/v1';

export const deployment: ApiObjects = {
  [`${CEPH_API}/cephclusters`]: [cluster],
  [`${CEPH_API}/cephblockpools`]: [replicatedPool, erasureCodedPool],
  [`${CEPH_API}/cephfilesystems`]: [filesystem],
  [`${CEPH_API}/cephobjectstores`]: [objectStore],
  '/apis/storage.k8s.io/v1/storageclasses': [blockClass, filesystemClass, bucketClass, otherClass],
  '/api/v1/persistentvolumes': [blockVolume, staticVolume, otherVolume],
  '/api/v1/persistentvolumeclaims': [boundClaim, staticClaim, pendingClaim, otherClaim],
  '/api/v1/namespaces/rook-ceph/pods': pods,
};
