import { SelectedClustersContext } from '@kinvolk/headlamp-plugin/lib/lib/k8s/SelectedClustersContext';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { expect, it } from 'vitest';
import PVCDetailSection from '../components/PVCDetailSection';
import VolumesPage from '../components/VolumesPage';
import { blockVolume, boundClaim, deployment } from '../test/fixtures';
import { fakeApi, renderInHeadlamp, rowValue } from '../test/harness';
import { ResourceScope } from './ClusterScope';
import { RookCephDataProvider } from './RookCephDataContext';
const pvs = '/api/v1/persistentvolumes';
it('isolates identically named volumes across selected clusters', async () => {
  const two: Record<string, unknown[]> = Object.fromEntries(
    Object.keys(deployment).map(k => ['/clusters/second' + k, []])
  );
  const second = {
    ...blockVolume,
    metadata: { ...blockVolume.metadata, uid: 'second-pv' },
    spec: { ...blockVolume.spec, capacity: { storage: '88Gi' } },
  };
  const api = fakeApi({ ...deployment, ...two, ['/clusters/second' + pvs]: [second] });
  renderInHeadlamp(
    <SelectedClustersContext.Provider value={['test-cluster', 'second']}>
      <RookCephDataProvider>
        <VolumesPage />
      </RookCephDataProvider>
    </SelectedClustersContext.Provider>
  );
  await screen.findByText('Persistent Volumes (2)');
  expect(api.requests).not.toContain('/clusters/second' + pvs);
  await userEvent.selectOptions(screen.getByLabelText('Kubernetes cluster'), 'second');
  await screen.findByText('Persistent Volumes (1)');
  const secondRow = screen.getByText('88Gi').closest('tr')!;
  await userEvent.click(within(secondRow).getByRole('button', { name: 'pvc-block' }));
  expect(rowValue('Capacity', await screen.findByRole('dialog'))).toHaveTextContent('88Gi');
  expect(
    within(screen.getByRole('dialog')).getByRole('link', { name: 'pvc-block' }).getAttribute('href')
  ).toMatch(/^\/c\/second/);
  expect(api.requests).toContain('/clusters/second' + pvs);
});
it('uses the source cluster for a claim drawer even on another active URL', async () => {
  const api = fakeApi({ ...deployment, ['/clusters/second' + pvs]: [blockVolume] });
  const resource = { cluster: 'second', jsonData: boundClaim };
  renderInHeadlamp(
    <ResourceScope resource={resource}>
      <PVCDetailSection resource={resource} />
    </ResourceScope>
  );
  await screen.findByText('Rook-Ceph Storage Details');
  expect(api.requests.filter(path => !path.includes('/plugins/rook/locales/'))).toEqual([
    '/clusters/second' + pvs + '/pvc-block',
  ]);
  expect(screen.getByRole('link', { name: 'ceph-block' }).getAttribute('href')).toMatch(
    /^\/c\/second/
  );
});
