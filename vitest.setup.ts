import '@testing-library/jest-dom/vitest';
// Headlamp looks up stateless kubeconfigs in IndexedDB before every request.
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Real Headlamp tables can take longer than one second under coverage on busy runners.
configure({ asyncUtilTimeout: 3000 });

// SDK feature detection can run at import time and a watch can open after unmount.
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null });
class SilentSocket extends EventTarget {
  static OPEN = 1;
  readyState = 0;
  send() {}
  close() {
    this.readyState = 3;
  }
}
Object.defineProperty(globalThis, 'WebSocket', {
  value: SilentSocket,
  writable: true,
  configurable: true,
});
Object.defineProperty(globalThis, 'fetch', {
  value: (url: string) => {
    // Iconify caches fetch at module import. Keep its delayed icon requests offline.
    if (/^https:\/\/api\.(iconify\.design|simplesvg\.com|unisvg\.com)\//.test(url))
      return Promise.resolve(new Response(null, { status: 404 }));
    throw new Error('Unexpected request outside fakeApi ' + url);
  },
  writable: true,
  configurable: true,
});
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    throw new Error('Unexpected console error: ' + args.join(' '));
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Node 22+ defines its own `localStorage` global, which shadows jsdom's. Depending on
// the version it is an object without the Storage methods or undefined, so install a
// working one whenever `getItem` is missing. Headlamp reads it at import time.
if (typeof globalThis.localStorage?.getItem !== 'function') {
  const store = new Map<string, string>();
  const storage: Storage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, String(value)),
    removeItem: key => void store.delete(key),
    clear: () => store.clear(),
    key: index => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
  for (const target of [globalThis, window]) {
    Object.defineProperty(target, 'localStorage', {
      value: storage,
      writable: true,
      configurable: true,
    });
  }
}

// jsdom has no layout. Reporting a fixed size makes the charts draw themselves.
class FixedSizeResizeObserver implements ResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const contentRect = { width: 1000, height: 20 } as DOMRectReadOnly;
    this.callback([{ target, contentRect } as ResizeObserverEntry], this);
  }
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = FixedSizeResizeObserver;
