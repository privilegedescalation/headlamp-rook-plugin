import {
  NameValueTable,
  PercentageBar,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { CephCluster, formatAge, formatBytes, isExternalCluster, Status } from '../api/k8s';
import { CustomResourceLink } from './common/links';
import { HealthLabel, PhaseLabel } from './common/StatusText';

/** Ceph starts warning about full OSDs at 85%, so flag it a little earlier. */
const NEARLY_FULL_PERCENT = 80;
/** Reads as "danger" on light and dark backgrounds alike. */
const NEARLY_FULL_COLOR = '#d32f2f';

function CapacitySection({ cluster }: { cluster: CephCluster }) {
  const {
    bytesTotal = 0,
    bytesUsed = 0,
    bytesAvailable = 0,
  } = cluster.status?.ceph?.capacity ?? {};
  if (bytesTotal <= 0) return null;
  const usedPercent = Math.round((bytesUsed / bytesTotal) * 100);
  return (
    <SectionBox title="Capacity">
      {/* One segment only: the bar draws a full-width background per segment, so a second
          one would hide the first. The background already stands for the free space. */}
      <PercentageBar
        data={[
          {
            name: 'Used',
            value: bytesUsed,
            ...(usedPercent > NEARLY_FULL_PERCENT && { fill: NEARLY_FULL_COLOR }),
          },
        ]}
        total={bytesTotal}
      />
      <NameValueTable
        rows={[
          { name: 'Used', value: `${formatBytes(bytesUsed)} (${usedPercent}%)` },
          { name: 'Available', value: formatBytes(bytesAvailable) },
          { name: 'Total', value: formatBytes(bytesTotal) },
        ]}
      />
    </SectionBox>
  );
}

function severityStatus(severity: string | undefined): Status {
  return severity === 'HEALTH_ERR' ? 'error' : 'warning';
}

/** The checks behind a HEALTH_WARN or HEALTH_ERR, as reported by Ceph. */
function HealthChecks({ cluster }: { cluster: CephCluster }) {
  const checks = Object.entries(cluster.status?.ceph?.details ?? {});
  if (checks.length === 0) return null;
  return (
    <SectionBox title="Health Checks">
      <NameValueTable
        rows={checks.map(([code, { severity, message }]) => ({
          name: code,
          value: (
            <>
              <StatusLabel status={severityStatus(severity)}>{severity ?? 'Unknown'}</StatusLabel>{' '}
              {message}
            </>
          ),
        }))}
      />
    </SectionBox>
  );
}

/** Health, version and capacity of one CephCluster. */
export default function ClusterStatusCard({ cluster }: { cluster: CephCluster }) {
  const { metadata, status } = cluster;
  const deviceClasses = (status?.storage?.deviceClasses ?? []).map(c => c.name).join(', ');
  return (
    <>
      <SectionBox title={`CephCluster: ${metadata.name}`}>
        <NameValueTable
          rows={[
            { name: 'Name', value: <CustomResourceLink plural="cephclusters" item={cluster} /> },
            { name: 'Health', value: <HealthLabel health={status?.ceph?.health} /> },
            {
              name: 'Health Last Checked',
              value: `${formatAge(status?.ceph?.lastChecked)} ago`,
              hide: !status?.ceph?.lastChecked,
            },
            { name: 'Phase', value: <PhaseLabel phase={status?.phase} /> },
            { name: 'Message', value: status?.message, hide: !status?.message },
            { name: 'Ceph Version', value: status?.version?.version ?? '—' },
            { name: 'Device Classes', value: deviceClasses, hide: !deviceClasses },
            { name: 'Mode', value: 'External', hide: !isExternalCluster(cluster) },
            { name: 'Namespace', value: metadata.namespace ?? '—' },
            { name: 'Age', value: formatAge(metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <HealthChecks cluster={cluster} />
      <CapacitySection cluster={cluster} />
    </>
  );
}
