import {
  NameValueTable,
  PercentageBar,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React, { useEffect, useReducer } from 'react';
import { CephCluster, formatAge, formatBytes, isExternalCluster, Status } from '../api/k8s';
import { useRookTranslation } from '../i18n';
import { CustomResourceLink } from './common/links';
import { HealthLabel, PhaseLabel } from './common/StatusText';

/** Ceph starts warning about full OSDs at 85%, so flag it a little earlier. */
const NEARLY_FULL_PERCENT = 80;
/** Reads as "danger" on light and dark backgrounds alike. */
const NEARLY_FULL_COLOR = '#d32f2f';

function CapacitySection({ cluster }: { cluster: CephCluster }) {
  const t = useRookTranslation();
  const {
    bytesTotal = 0,
    bytesUsed = 0,
    bytesAvailable = 0,
  } = cluster.status?.ceph?.capacity ?? {};
  if (bytesTotal <= 0) return null;
  const usedPercent = Math.round((bytesUsed / bytesTotal) * 100);
  return (
    <SectionBox title={t('Capacity')}>
      {/* One segment only: the bar draws a full-width background per segment, so a second
          one would hide the first. The background already stands for the free space. */}
      <PercentageBar
        data={[
          {
            name: t('Used'),
            value: bytesUsed,
            ...(usedPercent > NEARLY_FULL_PERCENT && { fill: NEARLY_FULL_COLOR }),
          },
        ]}
        total={bytesTotal}
      />
      <NameValueTable
        rows={[
          { name: t('Used'), value: `${formatBytes(bytesUsed)} (${usedPercent}%)` },
          { name: t('Available'), value: formatBytes(bytesAvailable) },
          { name: t('Total'), value: formatBytes(bytesTotal) },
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
  const t = useRookTranslation();
  const checks = Object.entries(cluster.status?.ceph?.details ?? {});
  if (checks.length === 0) return null;
  return (
    <SectionBox title={t('Health Checks')}>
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

// Rook accepts compound Go durations such as 1h30m. Subsecond intervals
// always fall below the five-minute floor.
function checkInterval(value = '') {
  let seconds = 0;
  const units = { h: 3600, m: 60, s: 1 };
  for (const match of value.matchAll(/(\d+(?:\.\d+)?)(h|m(?!s)|s)/g)) {
    seconds += Number(match[1]) * units[match[2] as keyof typeof units];
  }
  return seconds * 1000;
}

function ReportTime({ cluster }: { cluster: CephCluster }) {
  const t = useRookTranslation();
  const checked = cluster.status?.ceph?.lastChecked;
  const when = Date.parse(checked ?? '');
  const config = cluster.spec?.healthCheck?.daemonHealth?.status;
  const [, tick] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    if (!Number.isFinite(when)) return;
    const timer = window.setInterval(tick, 15000);
    return () => window.clearInterval(timer);
  }, [when]);
  const stale = Date.now() - when > Math.max(300000, 3 * checkInterval(config?.interval));
  const reason = config?.disabled
    ? 'Status checks disabled'
    : !Number.isFinite(when)
    ? 'Report time unknown'
    : stale
    ? 'Stale report'
    : '';
  return (
    <>
      {Number.isFinite(when) && (
        <time dateTime={checked} title={checked}>
          {formatAge(checked)} ago
        </time>
      )}
      {reason && (
        <>
          {' '}
          <StatusLabel status="warning">{t(reason)}</StatusLabel>{' '}
          {t('Health and capacity reflect the last report.')}
        </>
      )}
    </>
  );
}

/** Health, version and capacity of one CephCluster. */
export default function ClusterStatusCard({ cluster }: { cluster: CephCluster }) {
  const t = useRookTranslation();
  const { metadata, status } = cluster;
  const deviceClasses = (status?.storage?.deviceClasses ?? []).map(c => c.name).join(', ');
  return (
    <>
      <SectionBox title={`CephCluster: ${metadata.name}`}>
        <NameValueTable
          rows={[
            { name: t('Name'), value: <CustomResourceLink plural="cephclusters" item={cluster} /> },
            { name: t('Health'), value: <HealthLabel health={status?.ceph?.health} /> },
            {
              name: t('Health Last Checked'),
              value: <ReportTime cluster={cluster} />,
            },
            { name: t('Phase'), value: <PhaseLabel phase={status?.phase} /> },
            { name: t('Message'), value: status?.message, hide: !status?.message },
            { name: t('Ceph Version'), value: status?.version?.version ?? '—' },
            { name: t('Device Classes'), value: deviceClasses, hide: !deviceClasses },
            { name: t('Mode'), value: 'External', hide: !isExternalCluster(cluster) },
            { name: t('Namespace'), value: metadata.namespace ?? '—' },
            { name: t('Age'), value: formatAge(metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <HealthChecks cluster={cluster} />
      <CapacitySection cluster={cluster} />
    </>
  );
}
