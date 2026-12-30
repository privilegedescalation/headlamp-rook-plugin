import { screen, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import {
  blockVolume,
  boundClaim,
  deployment,
  otherClaim,
  otherVolume,
  pendingClaim,
  pod,
  staticClaim,
} from '../test/fixtures';
import { fakeApi, renderInHeadlamp, rowValue } from '../test/harness';
import CephPodDetailSection from './CephPodDetailSection';
import PVCDetailSection from './PVCDetailSection';
import PVDetailSection from './PVDetailSection';

describe('PVCDetailSection', () => {
  it('reads only the bound volume', async () => {
    const api = fakeApi(deployment);
    renderInHeadlamp(<PVCDetailSection resource={{ jsonData: boundClaim }} />);
    await screen.findByText('Rook-Ceph Storage Details');
    expect(rowValue('Pool')).toHaveTextContent('replicated-pool');
    expect(rowValue('imageName')).toHaveTextContent('csi-vol-1');
    expect(new Set(api.requests)).toEqual(new Set(['/api/v1/persistentvolumes/pvc-block']));
  });

  it('recognises a statically provisioned claim by its volume', async () => {
    fakeApi(deployment);
    renderInHeadlamp(<PVCDetailSection resource={staticClaim} />);
    await screen.findByText('Rook-Ceph Storage Details');
    expect(rowValue('Pool')).toHaveTextContent('shared-fs (filesystem)');
  });

  it('explains a claim that is still waiting for its volume', () => {
    const api = fakeApi(deployment);
    renderInHeadlamp(<PVCDetailSection resource={pendingClaim} />);
    expect(rowValue('Volume')).toHaveTextContent('Waiting for the CSI provisioner');
    expect(rowValue('Type')).toHaveTextContent('Block (RBD)');
    expect(api.requests).toEqual([]);
  });

  it('stays away from claims of other provisioners', () => {
    const api = fakeApi(deployment);
    const { container } = renderInHeadlamp(<PVCDetailSection resource={otherClaim} />);
    expect(container).toBeEmptyDOMElement();
    expect(api.requests).toEqual([]);
  });

  it('renders nothing when the volume uses another driver', async () => {
    const api = fakeApi(deployment);
    const claim = { ...staticClaim, spec: { volumeName: 'pvc-other' } };
    const { container } = renderInHeadlamp(<PVCDetailSection resource={claim} />);
    await waitFor(() => expect(api.requests).not.toEqual([]));
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for an unbound claim without a known provisioner', () => {
    const claim = { metadata: { name: 'x', namespace: 'apps' }, spec: {} };
    const { container } = renderInHeadlamp(<PVCDetailSection resource={claim} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('PVDetailSection', () => {
  it('describes Rook volumes only', () => {
    renderInHeadlamp(<PVDetailSection resource={{ jsonData: blockVolume }} />);
    expect(rowValue('Volume Handle')).toHaveTextContent('handle-block');
    expect(screen.getByRole('link', { name: 'ceph-block' })).toBeInTheDocument();
  });

  it('renders nothing for other volumes', () => {
    const { container } = renderInHeadlamp(<PVDetailSection resource={otherVolume} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('CephPodDetailSection', () => {
  const labels = { app: 'rook-ceph-osd' };

  it('names the daemon and its containers', () => {
    renderInHeadlamp(<CephPodDetailSection resource={pod('osd', labels, { restarts: 2 })} />);
    expect(rowValue('Role')).toHaveTextContent('OSD');
    expect(rowValue('Container: main')).toHaveTextContent('Running, 2 restarts');
  });

  it.each([
    [{ waiting: { reason: 'CrashLoopBackOff' } }, 'Waiting: CrashLoopBackOff'],
    [{ waiting: {} }, 'Waiting: unknown reason'],
    [{ terminated: { reason: 'Error', exitCode: 1 } }, 'Error (exit 1)'],
    [{ terminated: {} }, 'Terminated'],
    [undefined, 'Unknown'],
  ])('describes container state %j', (state, text) => {
    const crashed = pod('osd', labels, { ready: false });
    crashed.status!.containerStatuses![0].state = state;
    renderInHeadlamp(<CephPodDetailSection resource={crashed} />);
    expect(rowValue('Container: main')).toHaveTextContent(text);
  });

  it('renders nothing for other pods', () => {
    const { container } = renderInHeadlamp(
      <CephPodDetailSection resource={pod('web', { app: 'web' })} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
