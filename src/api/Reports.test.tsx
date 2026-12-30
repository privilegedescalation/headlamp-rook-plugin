import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { expect, it, vi } from 'vitest';
import ClusterStatusCard from '../components/ClusterStatusCard';
import FilesystemsPage from '../components/FilesystemsPage';
import OverviewPage from '../components/OverviewPage';
import PVCDetailSection from '../components/PVCDetailSection';
import StorageClassesPage from '../components/StorageClassesPage';
import {
  blockClass,
  boundClaim,
  CEPH_API,
  cluster,
  deployment,
  filesystem,
  otherClaim,
  pod,
  staticVolume,
} from '../test/fixtures';
import { fakeApi, renderInHeadlamp, renderPage, rowValue } from '../test/harness';
import { groupDaemons } from './daemons';
import { filterRookCephPVCs, podStatus } from './k8s';
const pvs = '/api/v1/persistentvolumes';
const claims = '/api/v1/persistentvolumeclaims';
const cp = CEPH_API + '/cephclusters';
const podPath = '/api/v1/namespaces/rook-ceph/pods';
const sc = '/apis/storage.k8s.io/v1/storageclasses';
it('#146 passive standby', async () => {
  fakeApi({
    ...deployment,
    [CEPH_API + '/cephfilesystems']: [
      {
        ...filesystem,
        spec: { ...filesystem.spec, metadataServer: { activeCount: 1, activeStandby: false } },
      },
    ],
  });
  renderPage(<FilesystemsPage />, { scope: 'filesystems' });
  const trigger = await screen.findByRole('button', { name: 'shared-fs' });
  expect(trigger.closest('tr')?.textContent).toContain('Passive');
  await userEvent.click(trigger);
  expect(rowValue('Standby mode', await screen.findByRole('dialog'))).toHaveTextContent('Passive');
});
it('#145 a retained Rook PV cannot capture an unrelated claim', () => {
  const retained = {
    ...staticVolume,
    status: { phase: 'Released' },
    spec: { ...staticVolume.spec, claimRef: { name: 'cache', namespace: 'apps', uid: 'old' } },
  };
  expect(filterRookCephPVCs([otherClaim], [], [retained])).toEqual([]);
});
it('#143 overview avoids false zeros after a 403', async () => {
  fakeApi(deployment, { [pvs]: 403, [claims]: 403 });
  renderPage(<OverviewPage />);
  await screen.findByText('Some data could not be loaded');
  expect(rowValue('Persistent Volumes')).toHaveTextContent('Unavailable');
  expect(rowValue('Persistent Volume Claims')).toHaveTextContent('Unavailable');
  expect(rowValue('Provisioned Capacity')).toHaveTextContent('Unavailable');
});
it('#143 SC avoids false zero counts after a 403', async () => {
  fakeApi(deployment, { [pvs]: 403 });
  renderPage(<StorageClassesPage />, { scope: 'classes' });
  await userEvent.click(await screen.findByRole('button', { name: 'ceph-block' }));
  expect(rowValue('Volumes', await screen.findByRole('dialog'))).toHaveTextContent('Unavailable');
});
it('#143 the known Rook PVC section explains if PV read fails', async () => {
  const api = fakeApi(deployment, { [pvs + '/pvc-block']: 403 });
  renderInHeadlamp(
    <PVCDetailSection
      resource={{
        ...boundClaim,
        metadata: {
          ...boundClaim.metadata,
          annotations: { 'volume.kubernetes.io/storage-provisioner': blockClass.provisioner },
        },
      }}
    />
  );
  await waitFor(() => expect(api.requests).toContain(pvs + '/pvc-block'));
  await screen.findByText('No permission to read the bound PersistentVolume');
});

it('#151 operator installed but no cluster shows setup advice', async () => {
  fakeApi({
    ...deployment,
    [cp]: [],
    [podPath]: [pod('operator', { app: 'rook-ceph-operator' })],
    [sc]: [],
    [CEPH_API + '/cephblockpools']: [],
    [CEPH_API + '/cephfilesystems']: [],
    [CEPH_API + '/cephobjectstores']: [],
    [pvs]: [],
    [claims]: [],
  });
  renderPage(<OverviewPage />);
  await screen.findByText('Daemon Health');
  expect(rowValue('Operator')).toHaveTextContent('1/1 ready');
  expect(screen.getByText('No visible CephCluster')).toBeInTheDocument();
});
it('#151 operator separated without classes is found', async () => {
  const api = fakeApi({
    ...deployment,
    [cp]: [{ ...cluster, metadata: { name: 'ceph', namespace: 'data' } }],
    [podPath]: [pod('operator', { app: 'rook-ceph-operator' })],
    [sc]: [],
    '/api/v1/namespaces/data/pods': [pod('mon', { app: 'rook-ceph-mon' }, { namespace: 'data' })],
  });
  renderPage(<OverviewPage />);
  await screen.findByText('Daemon Health');
  await waitFor(() => expect(rowValue('data / Monitors (MON)')).toHaveTextContent('1/1 ready'));
  expect(rowValue('Operator')).toHaveTextContent('1/1 ready');
  expect(api.requests).toContain(podPath);
});

it('#145 mismatched binding UID does not identify a new claim', () => {
  const retained = {
    ...staticVolume,
    spec: {
      ...staticVolume.spec,
      claimRef: { name: otherClaim.metadata.name, namespace: 'apps', uid: 'previous' },
    },
  };
  const current = {
    ...otherClaim,
    spec: { ...otherClaim.spec, volumeName: staticVolume.metadata.name },
  };
  expect(filterRookCephPVCs([current], [], [retained])).toEqual([]);
});
it.each([
  ['Pending', 'warning'],
  ['Running', 'warning'],
  ['Succeeded', 'success'],
  ['Failed', 'error'],
])('#152 prepare phase %s', (phase, status) => {
  const job = pod('prepare', { app: 'rook-ceph-osd-prepare' }, { ready: true, phase });
  expect(groupDaemons([job], new Set())[0].status).toBe(status);
  expect(podStatus(job)).toBe(status);
});
it('#144 ages a quiet report using the configured interval and updates on a fresh report', () => {
  vi.useFakeTimers();
  try {
    const report = (lastChecked?: string, disabled = false) => (
      <ClusterStatusCard
        cluster={{
          ...cluster,
          spec: { healthCheck: { daemonHealth: { status: { interval: '10m', disabled } } } },
          status: { ceph: { lastChecked, health: 'HEALTH_OK' } },
        }}
      />
    );
    const now = () => new Date().toISOString();
    const view = renderInHeadlamp(report(now()));
    act(() => vi.advanceTimersByTime(600000));
    expect(rowValue('Health Last Checked')).toHaveTextContent('10m ago');
    expect(screen.queryByText('Stale report')).toBeNull();
    act(() => vi.advanceTimersByTime(1800000));
    expect(screen.getByText('Stale report')).toBeInTheDocument();
    view.rerender(report(now()));
    expect(screen.queryByText('Stale report')).toBeNull();
    view.rerender(report(undefined));
    expect(screen.getByText('Report time unknown')).toBeInTheDocument();
    view.rerender(report(now(), true));
    expect(screen.getByText('Status checks disabled')).toBeInTheDocument();
    view.unmount();
  } finally {
    vi.useRealTimers();
  }
});

it('#152 distinguishes mixed preparation results', () => {
  const prepare = (phase: string) => pod(phase, { app: 'rook-ceph-osd-prepare' }, { phase });
  const result = (phase: string) =>
    groupDaemons([prepare('Succeeded'), prepare(phase)], new Set())[0];
  expect(result('Running')).toMatchObject({ status: 'warning', summary: '1/2 completed' });
  expect(result('Failed').status).toBe('error');
  expect(result('Succeeded').status).toBe('success');
});
it('#148 a delayed claim list does not block health', async () => {
  fakeApi(deployment);
  const request = globalThis.fetch;
  let release = () => {};
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  vi.stubGlobal('fetch', async (input: string) => {
    if (String(input).includes(claims)) await gate;
    return request(input);
  });
  renderPage(<OverviewPage />);
  await screen.findByText('Daemon Health');
  expect(rowValue('Persistent Volume Claims')).toHaveTextContent('Loading');
  await act(async () => release());
  await waitFor(() => expect(rowValue('Persistent Volume Claims')).toHaveTextContent('2 Bound'));
});
