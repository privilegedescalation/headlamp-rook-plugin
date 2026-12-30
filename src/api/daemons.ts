/** Classifies Rook-Ceph pods by the daemon they run and summarises each group. */

import {
  CephCluster,
  CephFilesystem,
  CephObjectStore,
  isExternalCluster,
  isPodReady,
  parseRookProvisioner,
  RookCephPod,
  RookCephStorageClass,
  Status,
} from './k8s';

export interface DaemonRole {
  /** Shown for one pod. */
  label: string;
  /** Heading for a group of pods, where it differs from the label. */
  groupLabel?: string;
  /** Pods of a job run to completion, so they do not count towards readiness. */
  isJob?: boolean;
}

/** Every known role, in display order. */
const ROLES = {
  operator: { label: 'Operator' },
  mon: { label: 'Monitor (MON)', groupLabel: 'Monitors (MON)' },
  mgr: { label: 'Manager (MGR)', groupLabel: 'Managers (MGR)' },
  osd: { label: 'OSD', groupLabel: 'OSDs' },
  mds: { label: 'Metadata Server (MDS)', groupLabel: 'Metadata Servers (MDS)' },
  rgw: { label: 'Object Gateway (RGW)', groupLabel: 'Object Gateways (RGW)' },
  nfs: { label: 'NFS Server', groupLabel: 'NFS Servers' },
  'rbd-mirror': { label: 'RBD Mirror', groupLabel: 'RBD Mirrors' },
  'fs-mirror': { label: 'CephFS Mirror', groupLabel: 'CephFS Mirrors' },
  'csi-operator': { label: 'CSI Operator' },
  'csi-rbd-provisioner': { label: 'CSI RBD Provisioner' },
  'csi-cephfs-provisioner': { label: 'CSI CephFS Provisioner' },
  'csi-nfs-provisioner': { label: 'CSI NFS Provisioner' },
  'csi-rbd-node': { label: 'CSI RBD Node Plugin', groupLabel: 'CSI RBD Node Plugins' },
  'csi-cephfs-node': { label: 'CSI CephFS Node Plugin', groupLabel: 'CSI CephFS Node Plugins' },
  'csi-nfs-node': { label: 'CSI NFS Node Plugin', groupLabel: 'CSI NFS Node Plugins' },
  exporter: { label: 'Ceph Exporter', groupLabel: 'Ceph Exporters' },
  crashcollector: { label: 'Crash Collector', groupLabel: 'Crash Collectors' },
  discover: { label: 'Device Discovery' },
  tools: { label: 'Toolbox' },
  'osd-prepare': { label: 'OSD Prepare Job', groupLabel: 'OSD Prepare Jobs', isJob: true },
} satisfies Record<string, DaemonRole>;

export type DaemonRoleId = keyof typeof ROLES;

const ROLE_IDS = Object.keys(ROLES) as DaemonRoleId[];

const ROLE_BY_APP_LABEL = new Map<string, DaemonRoleId>([
  ['rook-ceph-operator', 'operator'],
  ['rook-ceph-mon', 'mon'],
  ['rook-ceph-mgr', 'mgr'],
  ['rook-ceph-osd', 'osd'],
  ['rook-ceph-mds', 'mds'],
  ['rook-ceph-rgw', 'rgw'],
  ['rook-ceph-nfs', 'nfs'],
  ['rook-ceph-rbd-mirror', 'rbd-mirror'],
  ['rook-ceph-fs-mirror', 'fs-mirror'],
  ['rook-ceph-exporter', 'exporter'],
  ['rook-ceph-crashcollector', 'crashcollector'],
  ['rook-ceph-osd-prepare', 'osd-prepare'],
  ['rook-ceph-tools', 'tools'],
  ['rook-discover', 'discover'],
  // CSI pods deployed by the Rook operator itself
  ['csi-rbdplugin-provisioner', 'csi-rbd-provisioner'],
  ['csi-cephfsplugin-provisioner', 'csi-cephfs-provisioner'],
  ['csi-nfsplugin-provisioner', 'csi-nfs-provisioner'],
  ['csi-rbdplugin', 'csi-rbd-node'],
  ['csi-cephfsplugin', 'csi-cephfs-node'],
  ['csi-nfsplugin', 'csi-nfs-node'],
]);

/** CSI pods deployed by ceph-csi-operator, labelled `<driver name>-<plugin>`. */
const CSI_OPERATOR_APP = /^.+\.(rbd|cephfs|nfs)\.csi\.ceph\.com-(ctrlplugin|nodeplugin)$/;

export function getDaemonRole(labels: Record<string, string> | undefined): DaemonRoleId | null {
  const app = labels?.['app'] ?? '';
  const role = ROLE_BY_APP_LABEL.get(app);
  if (role) return role;
  const csi = CSI_OPERATOR_APP.exec(app);
  if (csi) {
    return `csi-${csi[1]}-${csi[2] === 'ctrlplugin' ? 'provisioner' : 'node'}` as DaemonRoleId;
  }
  if (labels?.['control-plane'] === 'ceph-csi-op-controller-manager') return 'csi-operator';
  return null;
}

export function daemonRole(id: DaemonRoleId): DaemonRole {
  return ROLES[id];
}

export interface DaemonGroup {
  id: DaemonRoleId;
  namespace?: string;
  unknown?: boolean;
  title: string;
  pods: RookCephPod[];
  ready: number;
  status: Status;
  /** Short description such as "3/3 ready" or "None found". */
  summary: string;
}

/** The daemons a deployment with these resources cannot work without. */
export function expectedDaemons(resources: {
  cephClusters: CephCluster[];
  filesystems: CephFilesystem[];
  objectStores: CephObjectStore[];
  storageClasses: RookCephStorageClass[];
}): Set<DaemonRoleId> {
  const { cephClusters, filesystems, objectStores, storageClasses } = resources;
  const expected = new Set<DaemonRoleId>();
  if (cephClusters.length === 0) return expected;

  expected.add('operator');
  // An external cluster's own daemons run somewhere else.
  if (cephClusters.some(c => !isExternalCluster(c))) {
    expected.add('mon').add('mgr').add('osd');
    if (filesystems.length > 0) expected.add('mds');
    if (objectStores.some(o => !o.spec?.gateway?.externalRgwEndpoints?.length)) expected.add('rgw');
  }
  for (const sc of storageClasses) {
    const type = parseRookProvisioner(sc.provisioner)?.type;
    if (type === 'rbd' || type === 'cephfs' || type === 'nfs') {
      expected.add(`csi-${type}-provisioner`).add(`csi-${type}-node`);
    }
  }
  return expected;
}

/** OSD pods sort by their numeric ID, everything else by name. */
function comparePods(a: RookCephPod, b: RookCephPod): number {
  const osd = (p: RookCephPod) => Number(p.metadata.labels?.['osd'] ?? NaN);
  return osd(a) - osd(b) || a.metadata.name.localeCompare(b.metadata.name);
}

function summarize(id: DaemonRoleId, pods: RookCephPod[], ready: number): [Status, string] {
  if (pods.length === 0) {
    // Ceph keeps serving data without the operator, but nothing gets reconciled.
    return id === 'operator' ? ['warning', 'Not running'] : ['error', 'None found'];
  }
  if (daemonRole(id).isJob) {
    const done = pods.filter(p => p.status?.phase === 'Succeeded').length;
    const failed = pods.some(p => p.status?.phase === 'Failed');
    return [
      failed ? 'error' : done === pods.length ? 'success' : 'warning',
      `${done}/${pods.length} completed`,
    ];
  }
  const status = ready === pods.length ? 'success' : ready > 0 ? 'warning' : 'error';
  return [status, `${ready}/${pods.length} ready`];
}

/** Groups pods by role. Expected roles are included even when they have no pods. */
export function groupDaemons(pods: RookCephPod[], expected: Set<DaemonRoleId>): DaemonGroup[] {
  const byRole = new Map<DaemonRoleId, RookCephPod[]>();
  for (const pod of pods) {
    const id = getDaemonRole(pod.metadata.labels);
    if (!id) continue;
    const bucket = byRole.get(id);
    if (bucket) bucket.push(pod);
    else byRole.set(id, [pod]);
  }
  return ROLE_IDS.filter(id => byRole.has(id) || expected.has(id)).map(id => {
    const members = (byRole.get(id) ?? []).sort(comparePods);
    const ready = members.filter(isPodReady).length;
    const [status, summary] = summarize(id, members, ready);
    const role = daemonRole(id);
    return { id, title: role.groupLabel ?? role.label, pods: members, ready, status, summary };
  });
}

/** Operator and CSI services can serve several deployments. Ceph daemons cannot. */
function sharedRole(id: DaemonRoleId) {
  return id === 'operator' || id.startsWith('csi-');
}

export function deploymentDaemons(
  resources: Parameters<typeof expectedDaemons>[0],
  pods: RookCephPod[],
  failedNamespaces: Set<string>,
  incomplete: boolean
): DaemonGroup[] {
  const { cephClusters, filesystems, objectStores } = resources;
  const scopes = new Set([...cephClusters, ...pods].map(x => x.metadata.namespace ?? ''));
  const shared = groupDaemons(pods, incomplete ? new Set() : expectedDaemons(resources)).filter(
    group => sharedRole(group.id)
  );
  // Without a provisioner prefix the operator may run in a different namespace.
  for (const group of shared) {
    if (group.id === 'operator' && !group.pods.length && !resources.storageClasses.length) {
      group.summary = 'Operator namespace unknown';
      group.unknown = true;
    }
  }
  const local: DaemonGroup[] = [];
  for (const namespace of scopes) {
    const here = (item: Pick<RookCephPod, 'metadata'>) =>
      (item.metadata.namespace ?? '') === namespace;
    const expected =
      failedNamespaces.has(namespace) || failedNamespaces.has('*')
        ? new Set<DaemonRoleId>()
        : expectedDaemons({
            cephClusters: cephClusters.filter(here),
            filesystems: filesystems.filter(here),
            objectStores: objectStores.filter(here),
            storageClasses: [],
          });
    for (const group of groupDaemons(pods.filter(here), expected)) {
      if (sharedRole(group.id)) continue;
      local.push({
        ...group,
        namespace,
        title: scopes.size > 1 ? namespace + ' / ' + group.title : group.title,
      });
    }
  }
  return [...shared, ...local];
}
