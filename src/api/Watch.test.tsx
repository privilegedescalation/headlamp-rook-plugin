import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { expect, it, vi } from 'vitest';
import BlockPoolsPage from '../components/BlockPoolsPage';
import { deployment, replicatedPool } from '../test/fixtures';
import { fakeApi, renderPage, rowValue } from '../test/harness';
function mockWatch() {
  const sockets: AuditSocket[] = [];
  class AuditSocket {
    static OPEN = 1;
    readyState = 1;
    handlers: Record<string, (e: Event | { data: string }) => void> = {};
    constructor(public url: string) {
      sockets.push(this);
    }
    addEventListener(t: string, f: (e: Event | { data: string }) => void) {
      this.handlers[t] = f;
    }
    removeEventListener() {}
    close() {
      this.readyState = 3;
    }
    send() {}
  }
  vi.stubGlobal('WebSocket', AuditSocket);
  return () => sockets.find(s => s.readyState === 1 && s.url.includes('cephblockpools'))!;
}

it('#149 watch events update a selected pool and a replacement stays closed', async () => {
  fakeApi(deployment);
  const ws = mockWatch();
  const view = renderPage(<BlockPoolsPage />, { scope: 'pools' });
  await userEvent.click(await screen.findByRole('button', { name: 'replicated-pool' }));

  await waitFor(() => expect(ws()).toBeDefined());
  const emit = async (
    type: string,
    rv: string,
    uid: string | undefined = replicatedPool.metadata.uid
  ) => {
    await act(async () =>
      ws().handlers.message({
        data: JSON.stringify({
          type,
          object: {
            ...replicatedPool,
            metadata: { ...replicatedPool.metadata, resourceVersion: rv, uid },
            status: { phase: 'Failure' },
          },
        }),
      })
    );
  };
  await emit('MODIFIED', '2');
  await waitFor(() =>
    expect(rowValue('Phase', screen.getByRole('dialog'))).toHaveTextContent('Failure')
  );
  await emit('DELETED', '3');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await emit('ADDED', '4', 'replacement');
  await screen.findByRole('button', { name: 'replicated-pool' });
  expect(screen.queryByRole('dialog')).toBeNull();
  const socket = ws();
  view.unmount();
  await waitFor(() => expect(socket.readyState).toBe(3));
});
it('#150 refresh remains available after a host watch error', async () => {
  fakeApi(deployment);
  const ws = mockWatch();
  renderPage(<BlockPoolsPage />, { scope: 'pools' });
  await screen.findByText('Block Pools (2)');

  await waitFor(() => expect(ws()).toBeDefined());
  const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
  await act(async () => {
    const sock = ws();
    sock.handlers.error(new Event('error'));
    sock.close();
  });
  expect(logger).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Reload Rook data' })).toBeInTheDocument();
  logger.mockRestore();
  expect(screen.queryByText('Some data could not be loaded')).toBeNull();
  expect(screen.getByText('Block Pools (2)')).toBeInTheDocument();
});
