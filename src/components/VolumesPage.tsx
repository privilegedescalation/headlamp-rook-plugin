import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import {
  backingStore,
  formatAccessModes,
  formatAge,
  parseStorageToBytes,
  RookCephPersistentVolume,
} from '../api/k8s';
import { useRookCephContext } from '../api/RookCephDataContext';
import { useRookTranslation } from '../i18n';
import { ClaimLink, PersistentVolumeLink } from './common/links';
import ResourceListPage from './common/ResourceListPage';
import { ageColumn, RookTableColumn } from './common/RookTable';
import { PhaseLabel } from './common/StatusText';
import VolumeDetails from './VolumeDetails';

const COLUMNS: RookTableColumn<RookCephPersistentVolume>[] = [
  {
    label: 'Capacity',
    value: pv => parseStorageToBytes(pv.spec.capacity?.storage),
    render: pv => pv.spec.capacity?.storage ?? '—',
  },
  { label: 'Access Modes', value: pv => formatAccessModes(pv.spec.accessModes) },
  {
    label: 'Phase',
    value: pv => pv.status?.phase ?? 'Unknown',
    render: pv => <PhaseLabel phase={pv.status?.phase} />,
  },
  { label: 'Reclaim', value: pv => pv.spec.persistentVolumeReclaimPolicy ?? '—' },
  { label: 'Pool', value: pv => backingStore(pv.spec.csi?.volumeAttributes) ?? '—' },
  {
    label: 'Claim',
    value: ({ spec: { claimRef } }) => (claimRef ? `${claimRef.namespace}/${claimRef.name}` : '—'),
    render: pv => <ClaimLink claim={pv.spec.claimRef} />,
    width: 'auto',
  },
  ageColumn(),
];

function PersistentVolumeDetails({ pv }: { pv: RookCephPersistentVolume }) {
  const t = useRookTranslation();
  return (
    <>
      <SectionBox title={t('Persistent Volume')}>
        <NameValueTable
          rows={[
            { name: t('Name'), value: <PersistentVolumeLink name={pv.metadata.name} /> },
            { name: t('Phase'), value: <PhaseLabel phase={pv.status?.phase} /> },
            { name: t('Capacity'), value: pv.spec.capacity?.storage ?? '—' },
            { name: t('Access Modes'), value: formatAccessModes(pv.spec.accessModes) },
            { name: t('Reclaim Policy'), value: pv.spec.persistentVolumeReclaimPolicy ?? '—' },
            { name: t('Claim'), value: <ClaimLink claim={pv.spec.claimRef} /> },
            { name: t('Age'), value: formatAge(pv.metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <SectionBox title={t('Ceph Volume')}>
        <VolumeDetails spec={pv.spec} />
      </SectionBox>
    </>
  );
}

export default function VolumesPage() {
  const { persistentVolumes } = useRookCephContext();
  return (
    <ResourceListPage
      title="Persistent Volumes"
      items={persistentVolumes}
      resources={['persistentvolumes']}
      emptyMessage="No PersistentVolumes with a Rook-Ceph driver found."
      columns={COLUMNS}
      renderDetails={pv => <PersistentVolumeDetails pv={pv} />}
    />
  );
}
