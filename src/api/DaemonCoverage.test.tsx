import { screen, waitFor } from '@testing-library/react';
import React from 'react';
import { expect, it } from 'vitest';
import OverviewPage from '../components/OverviewPage';
import PodsPage from '../components/PodsPage';
import { CEPH_API, cluster, deployment, pod } from '../test/fixtures';
import { fakeApi, renderPage, rowValue } from '../test/harness';
const cp = CEPH_API + '/cephclusters';
const podPath = '/api/v1/namespaces/rook-ceph/pods';
const sc = '/apis/storage.k8s.io/v1/storageclasses';

it('#142 shows discovery errors instead of an empty page', async () => {
  fakeApi({ ...deployment, [podPath]: [] }, { [cp]: 403, [sc]: 403 });
  renderPage(<PodsPage />);
  await screen.findByText('Some data could not be loaded');
  expect(screen.queryByText('No Rook-Ceph pods found.')).toBeNull();
});
it('#142 a 404 for pods is an error', async () => {
  fakeApi(deployment, { [podPath]: 404 });
  renderPage(<OverviewPage />);
  await screen.findByText('Some data could not be loaded');
  expect(screen.queryByText('Not running')).toBeNull();
  expect(screen.queryByText('None found')).toBeNull();
});
it('#142 shows readable pods and names the failed namespace', async () => {
  const second = { ...cluster, metadata: { ...cluster.metadata, namespace: 'b', uid: 'b-1' } };
  const api = fakeApi(
    { ...deployment, [cp]: [cluster, second] },
    { '/api/v1/namespaces/b/pods': 403 }
  );
  renderPage(<PodsPage />);
  await screen.findByText('Some data could not be loaded');
  expect(api.requests).toContain(podPath);
  expect(await screen.findByText('rook-ceph-mon-a')).toBeVisible();
  expect(rowValue('pods / b')).toHaveTextContent('No permission');
  expect(screen.queryByText('None found')).toBeNull();
});
it('#141 detects missing monitors in only the affected namespace', async () => {
  const second = { ...cluster, metadata: { ...cluster.metadata, namespace: 'b', uid: 'b-1' } };
  fakeApi({
    ...deployment,
    [cp]: [cluster, second],
    '/api/v1/namespaces/b/pods': [pod('other-mgr', { app: 'rook-ceph-mgr' }, { namespace: 'b' })],
  });
  renderPage(<OverviewPage />);
  await screen.findByText('Daemon Health');
  await waitFor(() => expect(rowValue('b / Managers (MGR)')).toHaveTextContent('1/1 ready'));
  expect(rowValue('rook-ceph / Monitors (MON)')).toHaveTextContent('3/3 ready');
  expect(rowValue('b / Monitors (MON)')).toHaveTextContent('None found');
});
it('does not expect local daemons in an external namespace', async () => {
  const second = {
    ...cluster,
    metadata: { ...cluster.metadata, namespace: 'remote', uid: 'id-2' },
    spec: { external: { enable: true } },
  };
  fakeApi({ ...deployment, [cp]: [cluster, second], '/api/v1/namespaces/remote/pods': [] });
  renderPage(<OverviewPage />);
  await screen.findByText('Daemon Health');
  expect(screen.queryByText('remote / Monitors (MON)')).toBeNull();
  expect(rowValue('rook-ceph / Monitors (MON)')).toHaveTextContent('3/3 ready');
});
