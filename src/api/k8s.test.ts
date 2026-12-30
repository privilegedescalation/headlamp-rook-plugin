import { describe, expect, it } from 'vitest';
import {
  blockClass,
  blockVolume,
  boundClaim,
  bucketClass,
  cluster,
  erasureCodedPool,
  otherClaim,
  otherClass,
  otherVolume,
  pendingClaim,
  pod,
  replicatedPool,
  staticClaim,
  staticVolume,
} from '../test/fixtures';
import {
  backingStore,
  CephCluster,
  filterRookCephPVCs,
  formatAccessModes,
  formatAge,
  formatBytes,
  formatProtocol,
  formatRedundancy,
  formatStorageType,
  getPodRestarts,
  healthToStatus,
  isRookCephPersistentVolume,
  isRookCephProvisioner,
  isRookCephStorageClass,
  parseRookProvisioner,
  parseStorageToBytes,
  phaseToStatus,
  podStatus,
  sortByHealth,
  storageTypeOf,
  unwrapKubeObject,
} from './k8s';

describe('parseRookProvisioner', () => {
  it.each([
    ['rook-ceph.rbd.csi.ceph.com', 'rook-ceph', 'rbd'],
    ['storage.cephfs.csi.ceph.com', 'storage', 'cephfs'],
    ['rook-ceph.nfs.csi.ceph.com', 'rook-ceph', 'nfs'],
    ['rook-ceph.ceph.rook.io/bucket', 'rook-ceph', 'bucket'],
  ])('recognises %s', (provisioner, namespace, type) => {
    expect(parseRookProvisioner(provisioner)).toEqual({ namespace, type });
    expect(isRookCephProvisioner(provisioner)).toBe(true);
  });

  it.each([undefined, '', 'rancher.io/local-path', 'rbd.csi.ceph.com', 'tns.csi.io'])(
    'rejects %s',
    provisioner => {
      expect(parseRookProvisioner(provisioner)).toBeNull();
      expect(storageTypeOf(provisioner)).toBe('unknown');
    }
  );
});

describe('type guards', () => {
  it('accepts only Rook StorageClasses', () => {
    expect([blockClass, bucketClass, otherClass, null, 'x'].map(isRookCephStorageClass)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it('accepts only Rook PersistentVolumes', () => {
    const items = [blockVolume, staticVolume, otherVolume, { spec: {} }, {}, null];
    expect(items.map(isRookCephPersistentVolume)).toEqual([true, true, false, false, false, false]);
  });
});

describe('unwrapKubeObject', () => {
  it('returns the raw JSON of Headlamp objects and leaves others alone', () => {
    expect(unwrapKubeObject({ jsonData: blockClass })).toBe(blockClass);
    expect(unwrapKubeObject(blockClass)).toBe(blockClass);
    expect(unwrapKubeObject(null)).toBeNull();
  });
});

describe('filterRookCephPVCs', () => {
  const claims = [boundClaim, staticClaim, pendingClaim, otherClaim];

  it('includes claims that are bound, static, or still pending', () => {
    expect(filterRookCephPVCs(claims, [blockClass], [blockVolume, staticVolume])).toEqual([
      boundClaim,
      staticClaim,
      pendingClaim,
    ]);
  });

  it('finds a pending claim by its StorageClass before a provisioner is recorded', () => {
    const unannotated = { ...pendingClaim, metadata: { name: 'stuck', namespace: 'apps' } };
    expect(filterRookCephPVCs([unannotated], [blockClass], [])).toEqual([unannotated]);
    expect(filterRookCephPVCs([unannotated], [], [])).toEqual([]);
  });
});

describe('backingStore', () => {
  it('names the pool, or says what it names instead', () => {
    expect(backingStore({ pool: 'p', fsName: 'fs' })).toBe('p');
    expect(backingStore({ fsName: 'fs' })).toBe('fs (filesystem)');
    expect(backingStore({ objectStoreName: 'store' })).toBe('store (object store)');
    expect(backingStore({})).toBeNull();
    expect(backingStore(undefined)).toBeNull();
  });
});

describe('formatRedundancy', () => {
  it('ignores the zeroed erasure coding defaults on replicated pools', () => {
    expect(formatRedundancy(replicatedPool.spec)).toBe('3× replicated');
  });

  it('describes erasure coding', () => {
    expect(formatRedundancy(erasureCodedPool.spec)).toBe('EC 4+2');
  });

  it('has a placeholder for unknown pools', () => {
    expect(formatRedundancy(undefined)).toBe('—');
  });
});

describe('statuses', () => {
  it('maps cluster health, keeping unknown health neutral', () => {
    expect(['HEALTH_OK', 'HEALTH_WARN', 'HEALTH_ERR', undefined].map(healthToStatus)).toEqual([
      'success',
      'warning',
      'error',
      '',
    ]);
  });

  it.each([
    ['Ready', 'success'],
    ['Connected', 'success'],
    ['Bound', 'success'],
    ['Connecting', 'warning'],
    ['Pending', 'warning'],
    ['Failure', 'error'],
    ['Lost', 'error'],
    ['SomethingNew', ''],
    [undefined, ''],
  ])('maps phase %s to "%s"', (phase, status) => {
    expect(phaseToStatus(phase)).toBe(status);
  });

  it('puts the clusters that need attention first', () => {
    const named = (name: string, health?: string): CephCluster => ({
      ...cluster,
      metadata: { name },
      status: { ceph: { health } },
    });
    const sorted = sortByHealth([
      named('ok', 'HEALTH_OK'),
      named('new'),
      named('warn', 'HEALTH_WARN'),
      named('err', 'HEALTH_ERR'),
    ]);
    expect(sorted.map(c => c.metadata.name)).toEqual(['err', 'warn', 'new', 'ok']);
  });

  it('treats completed pods as fine and pending ones as a warning', () => {
    expect(podStatus(pod('a', {}))).toBe('success');
    expect(podStatus(pod('a', {}, { ready: false, phase: 'Succeeded' }))).toBe('success');
    expect(podStatus(pod('a', {}, { ready: false, phase: 'Pending' }))).toBe('warning');
    expect(podStatus(pod('a', {}, { ready: false }))).toBe('error');
  });
});

describe('formatting', () => {
  const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();

  it.each([
    [30, '30s'],
    [5 * 60, '5m'],
    [3 * 3600, '3h'],
    [2 * 86400, '2d'],
    [-60, '0s'],
  ])('formats an age of %s seconds as %s', (seconds, expected) => {
    expect(formatAge(ago(seconds))).toBe(expected);
  });

  it('does not invent an age for missing or invalid timestamps', () => {
    expect(formatAge(undefined)).toBe('unknown');
    expect(formatAge('not a date')).toBe('unknown');
  });

  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1.0 KiB'],
    [1.5 * 1024 ** 4, '1.5 TiB'],
    [2 * 1024 ** 5, '2.0 PiB'],
    [3 * 1024 ** 6, '3.0 EiB'],
    [-1, '—'],
    [NaN, '—'],
  ])('formats %s bytes as %s', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });

  it.each([
    ['10Gi', 10 * 1024 ** 3],
    ['1.5Ti', 1.5 * 1024 ** 4],
    ['2Ei', 2 * 1024 ** 6],
    ['5k', 5000],
    ['1E', 1e18],
    ['1e3', 1000],
    ['1E3', 1000],
    ['500m', 0.5],
    ['1024', 1024],
    ['junk', 0],
    ['', 0],
    [undefined, 0],
  ])('parses the quantity %s', (quantity, expected) => {
    expect(parseStorageToBytes(quantity)).toBe(expected);
  });

  it('abbreviates access modes', () => {
    expect(formatAccessModes(['ReadWriteOnce', 'ReadOnlyMany', 'Custom'])).toBe('RWO, ROX, Custom');
    expect(formatAccessModes([])).toBe('—');
    expect(formatAccessModes(undefined)).toBe('—');
  });

  it('labels storage types', () => {
    expect(formatStorageType('cephfs')).toBe('Filesystem (CephFS)');
    expect(formatProtocol('bucket')).toBe('Bucket');
  });

  it('sums restarts over containers', () => {
    expect(getPodRestarts(pod('a', {}, { restarts: 4 }))).toBe(4);
    expect(getPodRestarts({ metadata: { name: 'a' } })).toBe(0);
  });
});
