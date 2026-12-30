import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { deployment } from '../test/fixtures';
import { ApiFailures, contrastRatio, fakeApi, renderPage, rowValue } from '../test/harness';
import BlockPoolsPage from './BlockPoolsPage';
import FilesystemsPage from './FilesystemsPage';
import ObjectStoresPage from './ObjectStoresPage';
import StorageClassesPage from './StorageClassesPage';
import VolumesPage from './VolumesPage';

const CEPH = '/apis/ceph.rook.io/v1';

const PAGES = [
  {
    Page: BlockPoolsPage,
    scope: 'pools' as const,
    title: 'Block Pools (2)',
    path: `${CEPH}/cephblockpools`,
    item: 'ec-pool',
  },
  {
    Page: FilesystemsPage,
    scope: 'filesystems' as const,
    title: 'Filesystems (1)',
    path: `${CEPH}/cephfilesystems`,
    item: 'shared-fs',
  },
  {
    Page: ObjectStoresPage,
    scope: 'stores' as const,
    title: 'Object Stores (1)',
    path: `${CEPH}/cephobjectstores`,
    item: 'objects',
  },
  {
    Page: StorageClassesPage,
    scope: 'classes' as const,
    title: 'Storage Classes (3)',
    path: '/apis/storage.k8s.io/v1/storageclasses',
    item: 'ceph-block',
  },
  {
    Page: VolumesPage,
    scope: 'volumes' as const,
    title: 'Persistent Volumes (2)',
    path: '/api/v1/persistentvolumes',
    item: 'static-media',
  },
];

async function open(Page: React.ComponentType, title: string, failures?: ApiFailures) {
  fakeApi(deployment, failures);
  renderPage(<Page />, { scope: PAGES.find(p => p.Page === Page)!.scope });
  await screen.findByRole('heading', { name: title });
}

/** The visible cell texts of the table row that contains the given item. */
function cellsOf(name: string): (string | null)[] {
  const row = screen.getByRole('button', { name }).closest('tr')!;
  return within(row)
    .getAllByRole('cell')
    .map(cell => cell.textContent);
}

describe.each(PAGES)('$title', ({ Page, title, path, item }) => {
  it('opens details that keyboard users can reach and close', async () => {
    const user = userEvent.setup();
    await open(Page, title);
    const trigger = screen.getByRole('button', { name: item });

    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: item });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('reports a failed list instead of an empty one', async () => {
    fakeApi(deployment, { [path]: 403 });
    renderPage(<Page />, { scope: PAGES.find(p => p.Page === Page)!.scope });
    expect(await screen.findByText(/You do not have permission to list/)).toBeInTheDocument();
    expect(screen.queryByText(/^No .* found\.$/)).not.toBeInTheDocument();
  });

  it('says when there is nothing to list', async () => {
    fakeApi({ ...deployment, [path]: [] });
    renderPage(<Page />, { scope: PAGES.find(p => p.Page === Page)!.scope });
    expect(await screen.findByText(/^No .* found\.$/)).toBeInTheDocument();
  });
});

describe('details dialog', () => {
  it.each(['light', 'dark'] as const)('is readable in the %s theme', async mode => {
    fakeApi(deployment);
    renderPage(<BlockPoolsPage />, { mode, scope: 'pools' });
    await userEvent.click(await screen.findByRole('button', { name: 'ec-pool' }));
    const dialog = await screen.findByRole('dialog');
    const { backgroundColor, color } = getComputedStyle(dialog);
    expect(contrastRatio(color, backgroundColor)).toBeGreaterThan(4.5);
  });

  it('gets out of the way of the side panel that links open in', async () => {
    await open(VolumesPage, 'Persistent Volumes (2)');
    await userEvent.click(screen.getByRole('button', { name: 'pvc-block' }));
    const dialog = await screen.findByRole('dialog');
    const link = within(dialog).getByRole('link', { name: 'apps/database' });
    expect(link).toHaveAttribute(
      'href',
      '/c/test-cluster/storage/persistentvolumeclaims/apps/database'
    );
    await userEvent.click(link);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('page contents', () => {
  it('describes erasure coded and replicated block pools', async () => {
    await open(BlockPoolsPage, 'Block Pools (2)');
    expect(cellsOf('ec-pool')).toContain('EC 4+2');
    expect(cellsOf('replicated-pool')).toContain('3× replicated');
    await userEvent.click(screen.getByRole('button', { name: 'replicated-pool' }));
    const dialog = await screen.findByRole('dialog');
    expect(rowValue('Redundancy', dialog)).toHaveTextContent('3× replicated');
    expect(rowValue('Require Safe Replica Size', dialog)).toHaveTextContent('true');
  });

  it('describes every pool of a filesystem', async () => {
    await open(FilesystemsPage, 'Filesystems (1)');
    await userEvent.click(screen.getByRole('button', { name: 'shared-fs' }));
    const dialog = await screen.findByRole('dialog');
    expect(rowValue('Metadata', dialog)).toHaveTextContent('3× replicated');
    expect(rowValue('Data: media', dialog)).toHaveTextContent('EC 3+2');
  });

  it('shows object store pools and endpoints', async () => {
    await open(ObjectStoresPage, 'Object Stores (1)');
    await userEvent.click(screen.getByRole('button', { name: 'objects' }));
    const dialog = await screen.findByRole('dialog');
    expect(rowValue('Data Pool', dialog)).toHaveTextContent('EC 2+1');
    const copy = screen.getByRole('button', { name: /Copy endpoint/ });
    userEvent.setup();
    await userEvent.click(copy);
    await screen.findByText('Copied');
    expect(await navigator.clipboard.readText()).toBe('http://objects.example.com:80');
  });

  it('lists bucket classes and counts only bound volumes as bound', async () => {
    await open(StorageClassesPage, 'Storage Classes (3)');
    expect(cellsOf('ceph-bucket')).toEqual(
      expect.arrayContaining(['Object bucket', 'objects (object store)'])
    );
    await userEvent.click(screen.getByRole('button', { name: 'ceph-block' }));
    expect(rowValue('Volumes', await screen.findByRole('dialog'))).toHaveTextContent('1 (1 bound)');
  });

  it('names the filesystem of volumes without a pool and sorts capacity by size', async () => {
    await open(VolumesPage, 'Persistent Volumes (2)');
    expect(cellsOf('static-media')).toContain('shared-fs (filesystem)');
    await userEvent.click(screen.getByText('Capacity'));
    await waitFor(() => {
      const names = screen.getAllByRole('button', { name: /pvc-block|static-media/ });
      expect(names.map(n => n.textContent)).toEqual(['static-media', 'pvc-block']);
    });
  });
});
