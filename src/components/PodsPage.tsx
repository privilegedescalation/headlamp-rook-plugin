import {
  Loader,
  NameValueTable,
  SectionBox,
  SectionHeader,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { DaemonGroup, daemonRole } from '../api/daemons';
import { getPodRestarts, podStatus, RookCephPod } from '../api/k8s';
import { useRookCephContext } from '../api/RookCephDataContext';
import { useRookTranslation } from '../i18n';
import DataErrors from './common/DataErrors';
import { NodeLink, PodLink } from './common/links';
import { ageColumn, CompactTable, RookTableColumn } from './common/RookTable';

const STATUS_COLUMN: RookTableColumn<RookCephPod> = {
  label: 'Status',
  value: p => p.status?.phase ?? 'Unknown',
  render: p => <StatusLabel status={podStatus(p)}>{p.status?.phase ?? 'Unknown'}</StatusLabel>,
};
const NODE_COLUMN: RookTableColumn<RookCephPod> = {
  label: 'Node',
  value: p => p.spec?.nodeName ?? '—',
  render: p => <NodeLink name={p.spec?.nodeName} />,
};
const RESTARTS_COLUMN: RookTableColumn<RookCephPod> = { label: 'Restarts', value: getPodRestarts };

const POD_COLUMNS: RookTableColumn<RookCephPod>[] = [
  { label: 'Name', value: p => p.metadata.name, render: p => <PodLink pod={p} />, width: '2fr' },
  { label: 'Namespace', value: p => p.metadata.namespace ?? '—' },
  STATUS_COLUMN,
  NODE_COLUMN,
  RESTARTS_COLUMN,
  ageColumn(),
];

function labelColumn(label: string, key: string): RookTableColumn<RookCephPod> {
  return { label, value: p => p.metadata.labels?.[key] ?? '—' };
}

const OSD_COLUMNS: RookTableColumn<RookCephPod>[] = [
  {
    label: 'OSD',
    value: p => Number(p.metadata.labels?.['osd'] ?? NaN),
    render: p => p.metadata.labels?.['osd'] ?? '—',
    width: 'min-content',
  },
  ...POD_COLUMNS.slice(0, 4),
  labelColumn('Device Class', 'device-class'),
  labelColumn('Store', 'osd-store'),
  labelColumn('Failure Domain', 'failure-domain'),
  RESTARTS_COLUMN,
  ageColumn(),
];

function DaemonSection({ group }: { group: DaemonGroup }) {
  const t = useRookTranslation();
  return (
    <SectionBox title={`${group.title} (${group.pods.length})`}>
      {group.pods.length > 0 ? (
        <CompactTable columns={group.id === 'osd' ? OSD_COLUMNS : POD_COLUMNS} data={group.pods} />
      ) : (
        <NameValueTable
          rows={[
            {
              name: t('Status'),
              value: <StatusLabel status={group.status}>{group.summary}</StatusLabel>,
            },
          ]}
        />
      )}
    </SectionBox>
  );
}

export default function PodsPage() {
  const t = useRookTranslation();
  const { daemonGroups, loading, errors } = useRookCephContext();

  if (loading) return <Loader title={t('Loading Rook-Ceph pods')} />;

  const daemons = daemonGroups.filter(group => !daemonRole(group.id).isJob);
  const total = daemons.reduce((sum, group) => sum + group.pods.length, 0);
  const ready = daemons.reduce((sum, group) => sum + group.ready, 0);
  const missing = daemons
    .filter(group => group.pods.length === 0 && !group.unknown)
    .map(group => group.title);
  const relevant = errors.filter(
    e => !['persistentvolumes', 'persistentvolumeclaims', 'cephblockpools'].includes(e.resource)
  );
  const healthy =
    relevant.length === 0 && total > 0 && daemons.every(group => group.status === 'success');

  return (
    <>
      <SectionHeader title={t('Rook-Ceph Pods')} />
      <DataErrors errors={relevant} />

      {daemonGroups.length > 0 ? (
        <SectionBox title={t('Summary')}>
          <NameValueTable
            rows={[
              {
                name: t('Daemons'),
                value: (
                  <StatusLabel status={healthy ? 'success' : 'warning'}>
                    {ready}/{total} pods ready{relevant.length > 0 ? ' (partial)' : ''}
                  </StatusLabel>
                ),
              },
              { name: t('Missing'), value: missing.join(', '), hide: missing.length === 0 },
            ]}
          />
        </SectionBox>
      ) : (
        relevant.length === 0 && (
          <SectionBox title={t('No Pods')}>
            <NameValueTable rows={[{ name: t('Status'), value: t('No Rook-Ceph pods found.') }]} />
          </SectionBox>
        )
      )}

      {daemonGroups.map(group => (
        <DaemonSection key={JSON.stringify([group.namespace, group.id])} group={group} />
      ))}
    </>
  );
}
