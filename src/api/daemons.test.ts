import { describe, expect, it } from 'vitest';
import {
  blockClass,
  bucketClass,
  cluster,
  filesystem,
  filesystemClass,
  objectStore,
  pod,
  pods,
} from '../test/fixtures';
import { expectedDaemons, getDaemonRole, groupDaemons } from './daemons';
import { CephCluster, CephObjectStore } from './k8s';

describe('getDaemonRole', () => {
  it.each([
    ['rook-ceph-mds', 'mds'],
    ['rook-ceph-rgw', 'rgw'],
    ['rook-ceph.rbd.csi.ceph.com-ctrlplugin', 'csi-rbd-provisioner'],
    ['custom-ns.cephfs.csi.ceph.com-nodeplugin', 'csi-cephfs-node'],
    ['csi-rbdplugin-provisioner', 'csi-rbd-provisioner'],
    ['csi-cephfsplugin', 'csi-cephfs-node'],
    ['nginx', null],
    ['constructor', null],
  ])('maps app=%s to %s', (app, role) => {
    expect(getDaemonRole({ app })).toBe(role);
  });

  it('recognises the CSI operator, which has no app label', () => {
    expect(getDaemonRole({ 'control-plane': 'ceph-csi-op-controller-manager' })).toBe(
      'csi-operator'
    );
    expect(getDaemonRole(undefined)).toBeNull();
  });
});

describe('expectedDaemons', () => {
  const none = { filesystems: [], objectStores: [], storageClasses: [] };

  it('expects nothing without a cluster', () => {
    expect(expectedDaemons({ ...none, cephClusters: [], storageClasses: [blockClass] }).size).toBe(
      0
    );
  });

  it('expects the daemons that the deployed resources need', () => {
    const expected = expectedDaemons({
      cephClusters: [cluster],
      filesystems: [filesystem],
      objectStores: [objectStore],
      storageClasses: [filesystemClass, bucketClass],
    });
    expect([...expected].sort()).toEqual([
      'csi-cephfs-node',
      'csi-cephfs-provisioner',
      'mds',
      'mgr',
      'mon',
      'operator',
      'osd',
      'rgw',
    ]);
  });

  it('does not expect the daemons of an external cluster', () => {
    const external: CephCluster = { ...cluster, spec: { external: { enable: true } } };
    expect([...expectedDaemons({ ...none, cephClusters: [external] })]).toEqual(['operator']);
  });

  it('does not expect gateways that run elsewhere', () => {
    const remote: CephObjectStore = {
      ...objectStore,
      spec: { gateway: { externalRgwEndpoints: [{ ip: '192.0.2.1' }] } },
    };
    const expected = expectedDaemons({ ...none, cephClusters: [cluster], objectStores: [remote] });
    expect(expected.has('rgw')).toBe(false);
  });
});

describe('groupDaemons', () => {
  const groups = groupDaemons(pods, new Set(['operator', 'mon', 'nfs']));
  const byId = Object.fromEntries(groups.map(g => [g.id, g]));

  it('leaves out pods that are not Rook daemons', () => {
    expect(groups.flatMap(g => g.pods).map(p => p.metadata.name)).not.toContain('unrelated');
  });

  it('includes expected daemons without pods', () => {
    expect(byId['nfs']).toMatchObject({ status: 'error', summary: 'None found' });
    expect(byId['operator']).toMatchObject({ status: 'warning', summary: 'Not running' });
  });

  it('sorts OSDs by number', () => {
    expect(byId['osd'].pods.map(p => p.metadata.labels?.['osd'])).toEqual(['0', '2', '10']);
  });

  it('summarises readiness', () => {
    expect(byId['mon']).toMatchObject({ status: 'success', summary: '3/3 ready' });
    expect(byId['rgw']).toMatchObject({ status: 'error', summary: '0/1 ready' });
    const partly = groupDaemons(
      [pod('a', { app: 'rook-ceph-mon' }), pod('b', { app: 'rook-ceph-mon' }, { ready: false })],
      new Set()
    );
    expect(partly[0]).toMatchObject({ status: 'warning', summary: '1/2 ready' });
  });

  it('judges jobs by completion', () => {
    expect(byId['osd-prepare']).toMatchObject({ status: 'success', summary: '1/1 completed' });
    const failed = groupDaemons(
      [pod('a', { app: 'rook-ceph-osd-prepare' }, { ready: false, phase: 'Failed' })],
      new Set()
    );
    expect(failed[0]).toMatchObject({ status: 'error', summary: '0/1 completed' });
  });
});
