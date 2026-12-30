import { NameValueTable } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { backingStore, formatStorageType, PersistentVolumeSpec, storageTypeOf } from '../api/k8s';
import { StorageClassLink } from './common/links';

/** Where a Ceph CSI volume lives: driver, pool, handle and the driver's own attributes. */
export default function VolumeDetails({ spec }: { spec: PersistentVolumeSpec }) {
  const { driver, volumeHandle, volumeAttributes } = spec.csi ?? {};
  return (
    <NameValueTable
      rows={[
        { name: 'Type', value: formatStorageType(storageTypeOf(driver)) },
        { name: 'Driver', value: driver ?? '—' },
        { name: 'Pool', value: backingStore(volumeAttributes) ?? '—' },
        { name: 'Storage Class', value: <StorageClassLink name={spec.storageClassName} /> },
        { name: 'Volume Handle', value: volumeHandle ?? '—' },
        ...Object.entries(volumeAttributes ?? {})
          .filter(([name]) => name !== 'pool')
          .map(([name, value]) => ({ name, value })),
      ]}
    />
  );
}
