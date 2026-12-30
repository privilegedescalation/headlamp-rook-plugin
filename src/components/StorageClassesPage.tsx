import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React, { useMemo } from 'react';
import {
  backingStore,
  formatAge,
  formatStorageType,
  RookCephPersistentVolume,
  RookCephStorageClass,
  storageTypeOf,
} from '../api/k8s';
import { useRookCephContext } from '../api/RookCephDataContext';
import { useRookTranslation } from '../i18n';
import InfoSection from './common/InfoSection';
import { StorageClassLink } from './common/links';
import ResourceListPage from './common/ResourceListPage';
import { ageColumn, RookTableColumn } from './common/RookTable';

interface VolumeCount {
  total: number;
  bound: number;
}

export function countVolumesByClass(volumes: RookCephPersistentVolume[]): Map<string, VolumeCount> {
  const counts = new Map<string, VolumeCount>();
  for (const { spec, status } of volumes) {
    if (!spec.storageClassName) continue;
    const count = counts.get(spec.storageClassName) ?? { total: 0, bound: 0 };
    count.total++;
    if (status?.phase === 'Bound') count.bound++;
    counts.set(spec.storageClassName, count);
  }
  return counts;
}

function StorageClassDetails({
  sc,
  volumes,
}: {
  sc: RookCephStorageClass;
  volumes?: VolumeCount | null;
}) {
  const t = useRookTranslation();
  return (
    <>
      <SectionBox title={t('Storage Class')}>
        <NameValueTable
          rows={[
            { name: t('Name'), value: <StorageClassLink name={sc.metadata.name} /> },
            { name: t('Type'), value: formatStorageType(storageTypeOf(sc.provisioner)) },
            { name: t('Provisioner'), value: sc.provisioner },
            { name: t('Reclaim Policy'), value: sc.reclaimPolicy ?? '—' },
            { name: t('Volume Binding Mode'), value: sc.volumeBindingMode ?? '—' },
            {
              name: t('Volume Expansion'),
              value: sc.allowVolumeExpansion ? 'Allowed' : 'Not allowed',
            },
            {
              name: t('Volumes'),
              value:
                volumes === null
                  ? 'Unavailable'
                  : `${volumes?.total ?? 0} (${volumes?.bound ?? 0} bound)`,
            },
            { name: t('Age'), value: formatAge(sc.metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <InfoSection title={t('Parameters')} info={sc.parameters} />
    </>
  );
}

export default function StorageClassesPage() {
  const { storageClasses, persistentVolumes, errors, pending } = useRookCephContext();
  const unavailable =
    pending.includes('persistentvolumes') || errors.some(e => e.resource === 'persistentvolumes');
  const volumeCounts = useMemo(() => countVolumesByClass(persistentVolumes), [persistentVolumes]);
  const columns = useMemo<RookTableColumn<RookCephStorageClass>[]>(
    () => [
      { label: 'Type', value: sc => formatStorageType(storageTypeOf(sc.provisioner)) },
      { label: 'Provisioner', value: sc => sc.provisioner, width: 'auto' },
      { label: 'Pool', value: sc => backingStore(sc.parameters) ?? '—' },
      { label: 'Reclaim', value: sc => sc.reclaimPolicy ?? '—' },
      { label: 'Expansion', value: sc => (sc.allowVolumeExpansion ? 'Yes' : 'No') },
      {
        label: 'Volumes',
        value: sc => (unavailable ? 'Unavailable' : volumeCounts.get(sc.metadata.name)?.total ?? 0),
      },
      ageColumn(),
    ],
    [volumeCounts, unavailable]
  );
  return (
    <ResourceListPage
      title="Storage Classes"
      items={storageClasses}
      resources={['storageclasses', 'persistentvolumes']}
      emptyMessage="No StorageClasses with a Rook-Ceph provisioner found."
      columns={columns}
      renderDetails={sc => (
        <StorageClassDetails
          sc={sc}
          volumes={unavailable ? null : volumeCounts.get(sc.metadata.name)}
        />
      )}
    />
  );
}
