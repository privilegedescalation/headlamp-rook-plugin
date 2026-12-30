import {
  Loader,
  NameValueTable,
  SectionBox,
  SectionHeader,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import {
  CephBlockPool,
  CephFilesystem,
  CephObjectStore,
  formatBytes,
  formatProtocol,
  formatRedundancy,
  objectKey,
  parseStorageToBytes,
  PersistentVolumeClaim,
  phaseToStatus,
  StorageType,
  storageTypeOf,
} from '../api/k8s';
import { ResourceName, RookCephContextValue, useRookCephContext } from '../api/RookCephDataContext';
import { useRookTranslation } from '../i18n';
import ClusterStatusCard from './ClusterStatusCard';
import DataErrors from './common/DataErrors';
import { ClaimLink, CustomResourceLink, StorageClassLink } from './common/links';
import { ageColumn, CompactTable, RookTableColumn } from './common/RookTable';
import { PhaseLabel } from './common/StatusText';

/** Counts items per key, e.g. "2 Bound, 1 Pending", in order of first appearance. */
export function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
}

function StorageSummary({ context }: { context: RookCephContextValue }) {
  const t = useRookTranslation();
  const { blockPools, filesystems, objectStores, storageClasses } = context;
  const { persistentVolumes, persistentVolumeClaims } = context;

  const reported = (source: ResourceName | ResourceName[], value: React.ReactNode) => {
    const names = Array.isArray(source) ? source : [source];
    if (context.errors.some(e => names.includes(e.resource))) return t('Unavailable');
    return context.pending.some(name => names.includes(name)) ? t('Loading…') : value;
  };
  const types = countBy(storageClasses, sc => storageTypeOf(sc.provisioner));
  const typeSummary = [...types]
    .map(([type, count]) => `${count} ${formatProtocol(type as StorageType)}`)
    .join(', ');
  const capacity = persistentVolumes.reduce(
    (sum, pv) => sum + parseStorageToBytes(pv.spec.capacity?.storage),
    0
  );
  const claimPhases = countBy(persistentVolumeClaims, pvc => pvc.status?.phase ?? 'Unknown');

  return (
    <SectionBox title={t('Storage Summary')}>
      <NameValueTable
        rows={[
          {
            name: t('Storage Classes'),
            value: reported(
              'storageclasses',
              `${storageClasses.length}${typeSummary && ` (${typeSummary})`}`
            ),
          },
          { name: t('Block Pools'), value: reported('cephblockpools', String(blockPools.length)) },
          {
            name: t('Filesystems'),
            value: reported('cephfilesystems', String(filesystems.length)),
          },
          {
            name: t('Object Stores'),
            value: reported('cephobjectstores', String(objectStores.length)),
          },
          {
            name: t('Persistent Volumes'),
            value: reported('persistentvolumes', String(persistentVolumes.length)),
          },
          {
            name: t('Provisioned Capacity'),
            value: reported('persistentvolumes', formatBytes(capacity)),
          },
          {
            name: t('Persistent Volume Claims'),
            value: reported(
              ['persistentvolumeclaims', 'persistentvolumes', 'storageclasses'],
              claimPhases.size === 0
                ? '0'
                : [...claimPhases].map(([phase, count]) => (
                    <React.Fragment key={phase}>
                      <StatusLabel status={phaseToStatus(phase)}>
                        {count} {phase}
                      </StatusLabel>{' '}
                    </React.Fragment>
                  ))
            ),
          },
        ]}
      />
    </SectionBox>
  );
}

const CLAIM_COLUMNS: RookTableColumn<PersistentVolumeClaim>[] = [
  { label: 'Claim', value: objectKey, render: pvc => <ClaimLink claim={pvc.metadata} /> },
  {
    label: 'Phase',
    value: pvc => pvc.status?.phase ?? 'Unknown',
    render: pvc => <PhaseLabel phase={pvc.status?.phase} />,
  },
  {
    label: 'Storage Class',
    value: pvc => pvc.spec?.storageClassName ?? '—',
    render: pvc => <StorageClassLink name={pvc.spec?.storageClassName} />,
  },
  ageColumn(),
];

const POOL_COLUMNS: RookTableColumn<CephBlockPool>[] = [
  {
    label: 'Name',
    value: p => p.metadata.name,
    render: p => <CustomResourceLink plural="cephblockpools" item={p} />,
  },
  { label: 'Namespace', value: item => item.metadata.namespace ?? '—' },
  {
    label: 'Phase',
    value: p => p.status?.phase ?? 'Unknown',
    render: p => <PhaseLabel phase={p.status?.phase} />,
  },
  { label: 'Redundancy', value: p => formatRedundancy(p.spec) },
  { label: 'Failure Domain', value: p => p.spec?.failureDomain ?? '—' },
  ageColumn(),
];

const FILESYSTEM_COLUMNS: RookTableColumn<CephFilesystem>[] = [
  {
    label: 'Name',
    value: f => f.metadata.name,
    render: f => <CustomResourceLink plural="cephfilesystems" item={f} />,
  },
  { label: 'Namespace', value: item => item.metadata.namespace ?? '—' },
  {
    label: 'Phase',
    value: f => f.status?.phase ?? 'Unknown',
    render: f => <PhaseLabel phase={f.status?.phase} />,
  },
  { label: 'Active MDS', value: f => f.spec?.metadataServer?.activeCount ?? '—' },
  { label: 'Data Pools', value: f => f.spec?.dataPools?.length ?? 0 },
  ageColumn(),
];

const OBJECT_STORE_COLUMNS: RookTableColumn<CephObjectStore>[] = [
  {
    label: 'Name',
    value: o => o.metadata.name,
    render: o => <CustomResourceLink plural="cephobjectstores" item={o} />,
  },
  { label: 'Namespace', value: item => item.metadata.namespace ?? '—' },
  {
    label: 'Phase',
    value: o => o.status?.phase ?? 'Unknown',
    render: o => <PhaseLabel phase={o.status?.phase} />,
  },
  { label: 'Port', value: o => o.spec?.gateway?.port ?? '—' },
  { label: 'Instances', value: o => o.spec?.gateway?.instances ?? '—' },
  ageColumn(),
];

export default function OverviewPage() {
  const t = useRookTranslation();
  const context = useRookCephContext();
  const { cephClusters, clusterInstalled, daemonGroups, loading, errors } = context;

  const unboundClaims = context.persistentVolumeClaims.filter(p => p.status?.phase !== 'Bound');

  return (
    <>
      <SectionHeader title={t('Rook-Ceph Overview')} />
      <DataErrors errors={errors} />
      {loading && <Loader title={t('Loading Rook-Ceph data')} />}

      {clusterInstalled === false && (
        <SectionBox title={t('No visible CephCluster')}>
          <p>{t('No CephCluster found')}</p>
          <a href="https://rook.io/docs/rook/latest/Helm-Charts/ceph-cluster-chart/">
            {t('Ceph cluster setup guide')}
          </a>
        </SectionBox>
      )}

      {cephClusters.map(cluster => (
        <ClusterStatusCard key={objectKey(cluster)} cluster={cluster} />
      ))}

      {unboundClaims.length > 0 && (
        <SectionBox title={t('Attention: Claims Not Bound')}>
          <CompactTable columns={CLAIM_COLUMNS} data={unboundClaims} />
        </SectionBox>
      )}

      {daemonGroups.length > 0 && (
        <SectionBox title={t('Daemon Health')}>
          <NameValueTable
            rows={daemonGroups.map(({ title, status, summary }) => ({
              name: title,
              value: <StatusLabel status={status}>{summary}</StatusLabel>,
            }))}
          />
        </SectionBox>
      )}

      {clusterInstalled !== false && <StorageSummary context={context} />}

      {context.blockPools.length > 0 && (
        <SectionBox title={t('Block Pools')}>
          <CompactTable columns={POOL_COLUMNS} data={context.blockPools} />
        </SectionBox>
      )}
      {context.filesystems.length > 0 && (
        <SectionBox title={t('Filesystems')}>
          <CompactTable columns={FILESYSTEM_COLUMNS} data={context.filesystems} />
        </SectionBox>
      )}
      {context.objectStores.length > 0 && (
        <SectionBox title={t('Object Stores')}>
          <CompactTable columns={OBJECT_STORE_COLUMNS} data={context.objectStores} />
        </SectionBox>
      )}
    </>
  );
}
