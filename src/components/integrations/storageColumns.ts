/**
 * Columns added to Headlamp's own StorageClass and PersistentVolume tables.
 *
 * "Protocol" and "Pool" are deliberately generic names: other CSI plugins, such as
 * tns-csi, use the same ones so that a mixed cluster gets one column rather than two.
 */

import {
  backingStore,
  formatProtocol,
  isRookCephPersistentVolume,
  isRookCephStorageClass,
  RookCephPersistentVolume,
  RookCephStorageClass,
  storageTypeOf,
  unwrapKubeObject,
} from '../../api/k8s';
import { ContributedColumn } from './mergeColumns';

function forStorageClass(value: (sc: RookCephStorageClass) => string | null) {
  return (item: unknown) => {
    const sc = unwrapKubeObject(item);
    return isRookCephStorageClass(sc) ? value(sc) : null;
  };
}

function forVolume(value: (pv: RookCephPersistentVolume) => string | null) {
  return (item: unknown) => {
    const pv = unwrapKubeObject(item);
    return isRookCephPersistentVolume(pv) ? value(pv) : null;
  };
}

export const STORAGE_CLASS_COLUMNS: ContributedColumn[] = [
  {
    label: 'Protocol',
    getValue: forStorageClass(sc => formatProtocol(storageTypeOf(sc.provisioner))),
  },
  { label: 'Pool', getValue: forStorageClass(sc => backingStore(sc.parameters)) },
  {
    label: 'Cluster',
    // Bucket classes have no clusterID but do name the namespace of their object store.
    getValue: forStorageClass(
      ({ parameters }) => parameters?.['clusterID'] ?? parameters?.['objectStoreNamespace'] ?? null
    ),
  },
];

export const PERSISTENT_VOLUME_COLUMNS: ContributedColumn[] = [
  {
    label: 'Protocol',
    getValue: forVolume(pv => formatProtocol(storageTypeOf(pv.spec.csi?.driver))),
  },
  { label: 'Pool', getValue: forVolume(pv => backingStore(pv.spec.csi?.volumeAttributes)) },
];
