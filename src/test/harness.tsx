/**
 * Renders plugin components inside Headlamp's real providers and components, against a
 * fake API server. Only the network is faked, so tests cover the same list hooks,
 * dialogs, tables and themes that run in Headlamp.
 */

import {
  darkTheme,
  lightTheme,
} from '@kinvolk/headlamp-plugin/lib/components/App/defaultAppThemes';
import { createMuiTheme } from '@kinvolk/headlamp-plugin/lib/lib/themes';
import store from '@kinvolk/headlamp-plugin/lib/redux/stores/store';
import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import React from 'react';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { RookCephDataProvider } from '../api/RookCephDataContext';
import { ApiObjects } from './fixtures';

const CLUSTER = 'test-cluster';

/** Status codes to answer with instead of a list, by path. */
export type ApiFailures = Record<string, number>;

export interface FakeApi {
  /** Cluster-relative paths requested so far, without their query. */
  requests: string[];
  /** Replaces the objects served from now on. */
  objects: ApiObjects;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function respond(path: string, objects: ApiObjects, failures: ApiFailures): Response {
  if (failures[path]) {
    return jsonResponse({ message: `Failed with ${failures[path]}` }, failures[path]);
  }
  if (objects[path]) {
    return jsonResponse({
      kind: 'List',
      apiVersion: 'v1',
      metadata: { resourceVersion: '1' },
      items: objects[path],
    });
  }
  const [, listPath, name] = /^(.*)\/([^/]+)$/.exec(path) ?? [];
  const object = (objects[listPath] as { metadata: { name: string } }[] | undefined)?.find(
    item => item.metadata.name === name
  );
  return object ? jsonResponse(object) : jsonResponse({ message: 'not found' }, 404);
}

/** Serves the given objects to `fetch`. Paths that are not listed answer 404. */
export function fakeApi(objects: ApiObjects, failures: ApiFailures = {}): FakeApi {
  const api: FakeApi = { requests: [], objects };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
      const path = url.pathname.replace(`/clusters/${CLUSTER}`, '');
      api.requests.push(path);
      return respond(path, api.objects, failures);
    })
  );
  // Lists are watched over a WebSocket. This one never delivers anything.
  vi.stubGlobal(
    'WebSocket',
    class {
      static OPEN = 1;
      readyState = 0;
      addEventListener() {}
      removeEventListener() {}
      send() {}
      close() {}
    }
  );
  return api;
}

interface RenderOptions {
  mode?: 'light' | 'dark';
}

/** Renders a component the way Headlamp does for a page of the test cluster. */
export function renderInHeadlamp(ui: React.ReactElement, { mode = 'dark' }: RenderOptions = {}) {
  window.history.replaceState(null, '', `/c/${CLUSTER}/rook-ceph`);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={createMuiTheme(mode === 'dark' ? darkTheme : lightTheme)}>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>{ui}</BrowserRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </Provider>
  );
}

/** Renders a plugin page, which reads its data from the shared provider. */
export function renderPage(page: React.ReactElement, options?: RenderOptions) {
  return renderInHeadlamp(<RookCephDataProvider>{page}</RookCephDataProvider>, options);
}

/** The value shown next to a name in one of Headlamp's name/value tables. */
export function rowValue(name: string, container: HTMLElement = document.body): HTMLElement {
  const names = [...container.querySelectorAll('dt')].filter(dt => dt.textContent === name);
  if (names.length !== 1) throw new Error(`Found ${names.length} rows named "${name}"`);
  return names[0].nextElementSibling as HTMLElement;
}

/** WCAG contrast ratio of two opaque `rgb()` colours. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (color: string) => {
    const channels = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(value => {
      const c = Number(value) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
