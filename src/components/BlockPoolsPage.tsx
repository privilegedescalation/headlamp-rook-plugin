import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { CephBlockPool, formatAge, formatRedundancy, isErasureCoded } from '../api/k8s';
import { useRookCephContext } from '../api/RookCephDataContext';
import InfoSection from './common/InfoSection';
import { CustomResourceLink } from './common/links';
import ResourceListPage from './common/ResourceListPage';
import { ageColumn, RookTableColumn } from './common/RookTable';
import { PhaseLabel } from './common/StatusText';

const COLUMNS: RookTableColumn<CephBlockPool>[] = [
  { label: 'Namespace', value: p => p.metadata.namespace ?? '—' },
  {
    label: 'Phase',
    value: p => p.status?.phase ?? 'Unknown',
    render: p => <PhaseLabel phase={p.status?.phase} />,
  },
  { label: 'Redundancy', value: p => formatRedundancy(p.spec) },
  { label: 'Failure Domain', value: p => p.spec?.failureDomain ?? '—' },
  { label: 'Mirroring', value: p => (p.spec?.mirroring?.enabled ? 'Enabled' : 'Disabled') },
  ageColumn(),
];

function BlockPoolDetails({ pool }: { pool: CephBlockPool }) {
  const { spec, status, metadata } = pool;
  return (
    <>
      <SectionBox title="Block Pool">
        <NameValueTable
          rows={[
            { name: 'Name', value: <CustomResourceLink plural="cephblockpools" item={pool} /> },
            { name: 'Namespace', value: metadata.namespace ?? '—' },
            { name: 'Phase', value: <PhaseLabel phase={status?.phase} /> },
            { name: 'Redundancy', value: formatRedundancy(spec) },
            {
              name: 'Require Safe Replica Size',
              value: String(spec?.replicated?.requireSafeReplicaSize ?? '—'),
              hide: isErasureCoded(spec),
            },
            { name: 'Failure Domain', value: spec?.failureDomain ?? '—' },
            { name: 'Mirroring', value: spec?.mirroring?.enabled ? 'Enabled' : 'Disabled' },
            { name: 'Age', value: formatAge(metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <InfoSection title="Status Info" info={status?.info} />
    </>
  );
}

export default function BlockPoolsPage() {
  const { blockPools } = useRookCephContext();
  return (
    <ResourceListPage
      title="Block Pools"
      items={blockPools}
      resources={['cephblockpools']}
      emptyMessage="No CephBlockPool resources found."
      columns={COLUMNS}
      renderDetails={pool => <BlockPoolDetails pool={pool} />}
    />
  );
}
