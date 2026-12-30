import {
  NameValueTable,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { daemonRole, getDaemonRole } from '../api/daemons';
import {
  ContainerStatus,
  formatAge,
  getPodRestarts,
  podStatus,
  RookCephPod,
  unwrapKubeObject,
} from '../api/k8s';
import { useRookTranslation } from '../i18n';
import { NodeLink } from './common/links';

function describeState(state: ContainerStatus['state']): string {
  if (state?.running) return 'Running';
  if (state?.waiting) return `Waiting: ${state.waiting.reason ?? 'unknown reason'}`;
  if (state?.terminated) {
    const { reason = 'Terminated', exitCode } = state.terminated;
    return exitCode === undefined ? reason : `${reason} (exit ${exitCode})`;
  }
  return 'Unknown';
}

/** Added to Headlamp's Pod page for pods that run a Rook-Ceph daemon. */
export default function CephPodDetailSection({ resource }: { resource: unknown }) {
  const t = useRookTranslation();
  const pod = unwrapKubeObject(resource) as RookCephPod;
  const roleId = getDaemonRole(pod.metadata.labels);
  if (!roleId) return null;

  const finished = pod.status?.phase === 'Succeeded';
  return (
    <SectionBox title={t('Rook-Ceph Daemon Info')}>
      <NameValueTable
        rows={[
          { name: t('Role'), value: daemonRole(roleId).label },
          {
            name: t('Phase'),
            value: (
              <StatusLabel status={podStatus(pod)}>{pod.status?.phase ?? 'Unknown'}</StatusLabel>
            ),
          },
          { name: t('Node'), value: <NodeLink name={pod.spec?.nodeName} /> },
          { name: t('Restarts'), value: String(getPodRestarts(pod)) },
          { name: t('Age'), value: formatAge(pod.metadata.creationTimestamp) },
          ...(pod.status?.containerStatuses ?? []).map(container => ({
            name: `Container: ${container.name}`,
            value: (
              <StatusLabel status={container.ready || finished ? 'success' : 'warning'}>
                {describeState(container.state)}, {container.restartCount} restarts
              </StatusLabel>
            ),
          })),
        ]}
      />
    </SectionBox>
  );
}
