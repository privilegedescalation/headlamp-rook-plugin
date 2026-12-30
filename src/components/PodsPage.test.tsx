import { screen, within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { deployment } from '../test/fixtures';
import { ApiFailures, fakeApi, renderPage, rowValue } from '../test/harness';
import PodsPage from './PodsPage';

const PODS = '/api/v1/namespaces/rook-ceph/pods';

async function renderPods(objects = deployment, failures?: ApiFailures) {
  fakeApi(objects, failures);
  renderPage(<PodsPage />);
  await screen.findByRole('heading', { name: 'Rook-Ceph Pods' });
}

describe('PodsPage', () => {
  it('shows every Rook daemon and says which are missing', async () => {
    await renderPods();
    for (const title of [
      'Metadata Servers (MDS) (1)',
      'Object Gateways (RGW) (1)',
      'Operator (0)',
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    // 14 daemon pods: the job and the unrelated pod do not count
    expect(rowValue('Daemons')).toHaveTextContent('13/14 pods ready');
    expect(rowValue('Missing')).toHaveTextContent('Operator');
  });

  it('lists OSDs in numeric order with links to pod and node', async () => {
    await renderPods();
    const names = screen.getAllByRole('link', { name: /^rook-ceph-osd-/ });
    expect(names.map(n => n.textContent)).toEqual([
      'rook-ceph-osd-0',
      'rook-ceph-osd-2',
      'rook-ceph-osd-10',
    ]);
    expect(names[0]).toHaveAttribute('href', '/c/test-cluster/pods/rook-ceph/rook-ceph-osd-0');
    const row = names[0].closest('tr')!;
    expect(within(row).getByRole('link', { name: 'node-a' })).toHaveAttribute(
      'href',
      '/c/test-cluster/nodes/node-a'
    );
  });

  it('distinguishes having no pods from not being able to list them', async () => {
    await renderPods({ ...deployment, '/apis/ceph.rook.io/v1/cephclusters': [], [PODS]: [] });
    expect(screen.getByText('No Rook-Ceph pods found.')).toBeInTheDocument();
  });

  it('reports a failed pod list', async () => {
    await renderPods(deployment, { [PODS]: 403 });
    expect(rowValue('pods / rook-ceph')).toHaveTextContent(
      'You do not have permission to list pods'
    );
    expect(screen.queryByText('No Rook-Ceph pods found.')).not.toBeInTheDocument();
  });
});
