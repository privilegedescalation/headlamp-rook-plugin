import { NameValueTable } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { backingStore, formatStorageType, PersistentVolumeSpec, storageTypeOf } from '../api/k8s';
import { useRookTranslation } from '../i18n';
import { StorageClassLink } from './common/links';

/** Where a Ceph CSI volume lives: driver, pool, handle and the driver's own attributes. */
export default function VolumeDetails({ spec }: { spec: PersistentVolumeSpec }) {
  const t = useRookTranslation();
  const { driver, volumeHandle, volumeAttributes } = spec.csi ?? {};
  return (
    <NameValueTable
      rows={[
        { name: t('Type'), value: formatStorageType(storageTypeOf(driver)) },
        { name: t('Driver'), value: driver ?? '—' },
        { name: t('Pool'), value: backingStore(volumeAttributes) ?? '—' },
        { name: t('Storage Class'), value: <StorageClassLink name={spec.storageClassName} /> },
        { name: t('Volume Handle'), value: volumeHandle ?? '—' },
        ...Object.entries(volumeAttributes ?? {})
          .filter(([name]) => name !== 'pool')
          .map(([name, value]) => ({ name, value })),
      ]}
    />
  );
}
