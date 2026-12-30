import { screen } from '@testing-library/react';
import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { blockVolume, boundClaim, deployment, pod } from './test/fixtures';
import { fakeApi, renderInHeadlamp } from './test/harness';

const registered = vi.hoisted(() => ({
  sidebar: [] as { name: string; url?: string; parent: string | null }[],
  routes: [] as { path: string; sidebar: string; name: string; component: () => unknown }[],
  sections: [] as ((props: { resource: unknown }) => React.ReactNode)[],
  processors: [] as ((args: { id: string; columns: unknown[] }) => unknown[])[],
}));

vi.mock('@kinvolk/headlamp-plugin/lib', async importOriginal => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({ ready: true, t: (key: string) => (key === 'Name' ? 'Nombre' : key) }),
  registerSidebarEntry: (entry: never) => registered.sidebar.push(entry),
  registerRoute: (route: never) => registered.routes.push(route),
  registerDetailsViewSection: (section: never) => registered.sections.push(section),
  registerResourceTableColumnsProcessor: (fn: never) => registered.processors.push(fn),
}));

beforeAll(async () => {
  await import('./index');
});

describe('plugin registration', () => {
  it('gives every page a sidebar entry and a readable title', () => {
    expect(registered.routes).toHaveLength(7);
    for (const route of registered.routes) {
      expect(route.name).toMatch(/^Rook [A-Z]/);
      const entry = registered.sidebar.find(e => e.name === route.sidebar);
      expect(entry).toMatchObject({ url: route.path, parent: 'rook-ceph' });
    }
  });

  it.each([
    ['', 'Daemon Health', 8],
    ['/volumes', 'Persistent Volumes (2)', 1],
    ['/block-pools', 'Block Pools (2)', 1],
    ['/filesystems', 'Filesystems (1)', 1],
    ['/object-stores', 'Object Stores (1)', 1],
    ['/storage-classes', 'Storage Classes (3)', 2],
    ['/pods', 'rook-ceph-mon-a', 5],
  ] as const)('loads just the required lists on /rook-ceph%s', async (suffix, heading, count) => {
    const api = fakeApi(deployment);
    const Page = registered.routes.find(r => r.path === '/rook-ceph' + suffix)!.component;
    renderInHeadlamp(<>{Page() as React.ReactNode}</>);
    expect(await screen.findByText(heading)).toBeInTheDocument();
    expect(api.requests).toHaveLength(count);
    if (suffix === '/volumes') expect(screen.getByText('Nombre')).toBeInTheDocument();
  });

  it('adds a section to the pages it knows and to no others', () => {
    const render = (kind: string, jsonData: unknown) =>
      registered.sections.map(section => section({ resource: { kind, jsonData } }));
    expect(render('Pod', pod('a', { app: 'rook-ceph-mon' }))).not.toEqual([null]);
    expect(render('PersistentVolume', blockVolume)).not.toEqual([null]);
    expect(render('PersistentVolumeClaim', boundClaim)).not.toEqual([null]);
    expect(render('Service', {})).toEqual([null]);
  });

  it('extends only the StorageClass and PersistentVolume tables', () => {
    const labels = (id: string) =>
      registered.processors
        .flatMap(fn => fn({ id, columns: [] }) as { label: string }[])
        .map(column => column.label);
    expect(labels('headlamp-storageclasses')).toEqual(['Protocol', 'Pool', 'Cluster']);
    expect(labels('headlamp-persistentvolumes')).toEqual(['Protocol', 'Pool']);
    expect(labels('headlamp-pods')).toEqual([]);
  });
});
