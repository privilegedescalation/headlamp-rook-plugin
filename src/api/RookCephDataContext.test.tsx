import { act, renderHook, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  ApiObjects,
  blockClass,
  CEPH_API,
  cluster,
  deployment,
  otherClass,
  pod,
} from '../test/fixtures';
import { ApiFailures, fakeApi, renderPage } from '../test/harness';
import { RookCephContextValue, rookNamespaces, useRookCephContext } from './RookCephDataContext';

/** Loads the provider and returns the value it settles on. */
async function load(objects: ApiObjects, failures?: ApiFailures) {
  const api = fakeApi(objects, failures);
  let value: RookCephContextValue | undefined;
  function Probe() {
    value = useRookCephContext();
    return <p>{value.loading ? 'loading' : 'loaded'}</p>;
  }
  const { unmount } = renderPage(<Probe />);
  await screen.findByText('loaded');
  return { api, value: value!, unmount };
}

describe('RookCephDataProvider', () => {
  it('requires the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useRookCephContext())).toThrow('within a RookCephDataProvider');
    vi.restoreAllMocks();
  });

  it('loads every list once and keeps only what belongs to Rook', async () => {
    const { api, value } = await load(deployment);
    expect(api.requests.sort()).toEqual(Object.keys(deployment).sort());
    expect(value.clusterInstalled).toBe(true);
    expect(value.errors).toEqual([]);
    expect(value.storageClasses.map(sc => sc.metadata.name)).toEqual([
      'ceph-block',
      'ceph-fs',
      'ceph-bucket',
    ]);
    expect(value.persistentVolumes).toHaveLength(2);
    expect(value.persistentVolumeClaims.map(p => p.metadata.name)).toContain('stuck');
  });

  it('runs independent lists concurrently and waits for discovery before reading pods', async () => {
    const api = fakeApi(deployment);
    let release = () => {};
    const gate = new Promise<void>(resolve => (release = resolve));
    const respond = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: string) => {
      const response = respond(input);
      await gate;
      return response;
    });
    renderPage(<p>page</p>);
    await waitFor(() => expect(api.requests).toHaveLength(7));
    expect(api.requests.some(path => path.endsWith('/pods'))).toBe(false);
    await act(async () => release());
    await waitFor(() => expect(api.requests).toContain('/api/v1/namespaces/rook-ceph/pods'));
  });

  it('treats a missing CRD as "not installed" rather than an error', async () => {
    const { value } = await load({
      '/apis/storage.k8s.io/v1/storageclasses': [otherClass],
      '/api/v1/persistentvolumes': [],
      '/api/v1/persistentvolumeclaims': [],
      '/api/v1/namespaces/rook-ceph/pods': [],
    });
    expect(value.clusterInstalled).toBe(false);
    expect(value.errors).toEqual([]);
    expect(value.daemonGroups).toEqual([]);
  });

  it('reports a forbidden list and does not claim that Rook is missing', async () => {
    const { value } = await load(deployment, { [`${CEPH_API}/cephclusters`]: 403 });
    expect(value.clusterInstalled).toBeNull();
    expect(value.errors).toEqual([
      { resource: 'cephclusters', status: 403, message: 'Failed with 403' },
    ]);
  });

  it('does not report daemons as missing when pods could not be listed', async () => {
    const { value } = await load(deployment, { '/api/v1/namespaces/rook-ceph/pods': 500 });
    expect(value.daemonGroups).toEqual([]);
    expect(value.errors.map(e => e.resource)).toEqual(['pods']);
  });

  it('follows a cluster to its own namespace', async () => {
    const { value } = await load({
      ...deployment,
      [`${CEPH_API}/cephclusters`]: [
        { ...cluster, metadata: { name: 'ceph', namespace: 'storage' } },
      ],
      '/apis/storage.k8s.io/v1/storageclasses': [
        { ...blockClass, provisioner: 'storage.rbd.csi.ceph.com' },
      ],
      '/api/v1/namespaces/storage/pods': [
        pod('mon-a', { app: 'rook-ceph-mon' }, { namespace: 'storage' }),
      ],
    });
    await waitFor(() => expect(value.clusterInstalled).toBe(true));
    const mon = value.daemonGroups.find(g => g.id === 'mon');
    expect(mon?.pods.map(p => p.metadata.namespace)).toEqual(['storage']);
  });
});

describe('rookNamespaces', () => {
  it('combines cluster and operator namespaces, with a default', () => {
    const elsewhere = { ...cluster, metadata: { name: 'b', namespace: 'second' } };
    expect(rookNamespaces([cluster, elsewhere], [blockClass])).toEqual(['rook-ceph', 'second']);
    expect(rookNamespaces([], [])).toEqual(['rook-ceph']);
  });
});
