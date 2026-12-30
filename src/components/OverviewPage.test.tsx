import { screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { CephCluster } from '../api/k8s';
import { CEPH_API, cluster, deployment } from '../test/fixtures';
import { ApiFailures, fakeApi, renderPage, rowValue } from '../test/harness';
import OverviewPage from './OverviewPage';

async function renderOverview(objects = deployment, failures?: ApiFailures) {
  fakeApi(objects, failures);
  const view = renderPage(<OverviewPage />);
  await screen.findByRole('heading', { name: 'Rook-Ceph Overview' });
  await waitFor(() =>
    expect(screen.queryByRole('progressbar', { name: 'Loading Rook-Ceph data' })).toBeNull()
  );
  return view;
}

function withCluster(status: CephCluster['status']) {
  return { ...deployment, [`${CEPH_API}/cephclusters`]: [{ ...cluster, status }] };
}

describe('OverviewPage', () => {
  it('explains why the cluster is unhealthy', async () => {
    await renderOverview();
    expect(rowValue('Health')).toHaveTextContent('HEALTH_WARN');
    expect(rowValue('OSD_NEARFULL')).toHaveTextContent('1 nearfull osd(s)');
    expect(rowValue('Health Last Checked')).toHaveTextContent(/^\d+s ago$/);
  });

  it('draws the capacity bar from the used space only', async () => {
    const { container } = await renderOverview();
    expect(rowValue('Used')).toHaveTextContent('30.0 TiB (30%)');
    // One background, and one segment that ends up covering 30% of it. A second segment
    // would bring a background of its own and hide the first.
    const width = (selector: string) =>
      [...container.querySelectorAll(selector)].map(e => Number(e.getAttribute('width')));
    const [background, ...others] = width('.recharts-bar-background-rectangle');
    expect(others).toEqual([]);
    await waitFor(
      () => {
        const segments = width('.recharts-bar-rectangle path');
        expect(segments).toHaveLength(1);
        expect(segments[0] / background).toBeCloseTo(0.3, 2);
      },
      { timeout: 3000 }
    );
  });

  it('shows claims that are waiting for a volume', async () => {
    await renderOverview();
    const section = screen.getByRole('heading', { name: 'Attention: Claims Not Bound' });
    expect(section).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'apps/stuck' })).toHaveAttribute(
      'href',
      '/c/test-cluster/storage/persistentvolumeclaims/apps/stuck'
    );
    expect(rowValue('Persistent Volume Claims')).toHaveTextContent('2 Bound 1 Pending');
  });

  it('lists every daemon the deployment needs', async () => {
    await renderOverview();
    expect(rowValue('Operator')).toHaveTextContent('Not running');
    expect(rowValue('Metadata Servers (MDS)')).toHaveTextContent('1/1 ready');
    expect(rowValue('Object Gateways (RGW)')).toHaveTextContent('0/1 ready');
  });

  it('counts storage classes by type and tells pools apart by redundancy', async () => {
    await renderOverview();
    expect(rowValue('Storage Classes')).toHaveTextContent('3 (1 RBD, 1 CephFS, 1 Bucket)');
    const pool = screen.getByRole('link', { name: 'ec-pool' }).closest('tr')!;
    expect(within(pool).getByText('EC 4+2')).toBeInTheDocument();
  });

  it('distinguishes an empty cluster list from install guidance', async () => {
    await renderOverview({
      ...deployment,
      [CEPH_API + '/cephclusters']: [],
      '/api/v1/namespaces/rook-ceph/pods': [],
    });
    expect(screen.getByText('No CephCluster found')).toBeInTheDocument();
    expect(screen.queryByText('Daemon Health')).not.toBeInTheDocument();
  });

  it('reports missing permissions instead of a missing cluster', async () => {
    await renderOverview(deployment, { [`${CEPH_API}/cephclusters`]: 403 });
    expect(rowValue('cephclusters')).toHaveTextContent('You do not have permission to list');
    expect(screen.queryByText('Rook-Ceph Not Detected')).not.toBeInTheDocument();
  });

  it('shows other failures with their status', async () => {
    await renderOverview(deployment, { '/api/v1/persistentvolumes': 500 });
    expect(rowValue('persistentvolumes')).toHaveTextContent('Failed with 500 (HTTP 500)');
  });

  it('copes with a cluster that has not reported a status yet', async () => {
    await renderOverview(withCluster(undefined));
    expect(rowValue('Health')).toHaveTextContent('Unknown');
    expect(screen.queryByText('Capacity')).not.toBeInTheDocument();
  });

  it('marks a nearly full cluster', async () => {
    const capacity = { bytesTotal: 100, bytesUsed: 90, bytesAvailable: 10 };
    const { container } = await renderOverview(withCluster({ ceph: { capacity } }));
    await waitFor(() =>
      expect(container.querySelector('.recharts-bar-rectangle [fill="#d32f2f"]')).not.toBeNull()
    );
  });
});
