import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { CephFilesystem, formatAge, formatRedundancy } from '../api/k8s';
import { useRookCephContext } from '../api/RookCephDataContext';
import { useRookTranslation } from '../i18n';
import InfoSection from './common/InfoSection';
import { CustomResourceLink } from './common/links';
import ResourceListPage from './common/ResourceListPage';
import { ageColumn, RookTableColumn } from './common/RookTable';
import { PhaseLabel } from './common/StatusText';

function standby(f: CephFilesystem) {
  const active = f.spec?.metadataServer?.activeStandby;
  return active === undefined ? '—' : active ? 'Active' : 'Passive';
}
const COLUMNS: RookTableColumn<CephFilesystem>[] = [
  { label: 'Namespace', value: f => f.metadata.namespace ?? '—' },
  {
    label: 'Phase',
    value: f => f.status?.phase ?? 'Unknown',
    render: f => <PhaseLabel phase={f.status?.phase} />,
  },
  { label: 'Active MDS', value: f => f.spec?.metadataServer?.activeCount ?? '—' },
  { label: 'Standby mode', value: standby },
  { label: 'Data Pools', value: f => f.spec?.dataPools?.length ?? 0 },
  ageColumn(),
];

function FilesystemDetails({ filesystem }: { filesystem: CephFilesystem }) {
  const t = useRookTranslation();
  const { spec, status, metadata } = filesystem;
  return (
    <>
      <SectionBox title={t('Filesystem')}>
        <NameValueTable
          rows={[
            {
              name: t('Name'),
              value: <CustomResourceLink plural="cephfilesystems" item={filesystem} />,
            },
            { name: t('Namespace'), value: metadata.namespace ?? '—' },
            { name: t('Phase'), value: <PhaseLabel phase={status?.phase} /> },
            { name: t('Active MDS'), value: String(spec?.metadataServer?.activeCount ?? '—') },
            { name: t('Standby mode'), value: standby(filesystem) },
            { name: t('Age'), value: formatAge(metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <SectionBox title={t('Pools')}>
        <NameValueTable
          rows={[
            { name: t('Metadata'), value: formatRedundancy(spec?.metadataPool) },
            ...(spec?.dataPools ?? []).map((pool, i) => ({
              name: `Data: ${pool.name ?? i}`,
              value: formatRedundancy(pool),
            })),
          ]}
        />
      </SectionBox>
      <InfoSection title={t('Status Info')} info={status?.info} />
    </>
  );
}

export default function FilesystemsPage() {
  const { filesystems } = useRookCephContext();
  return (
    <ResourceListPage
      title="Filesystems"
      items={filesystems}
      resources={['cephfilesystems']}
      emptyMessage="No CephFilesystem resources found."
      columns={COLUMNS}
      renderDetails={filesystem => <FilesystemDetails filesystem={filesystem} />}
    />
  );
}
