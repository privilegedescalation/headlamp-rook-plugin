/** Headlamp resource classes for the Rook custom resources this plugin lists. */

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { ROOK_CEPH_API_GROUP, ROOK_CEPH_API_VERSION } from './k8s';

const apiVersion = `${ROOK_CEPH_API_GROUP}/${ROOK_CEPH_API_VERSION}`;

export class CephClusterResource extends K8s.cluster.KubeObject {
  static kind = 'CephCluster';
  static apiName = 'cephclusters';
  static apiVersion = apiVersion;
  static isNamespaced = true;
}

export class CephBlockPoolResource extends K8s.cluster.KubeObject {
  static kind = 'CephBlockPool';
  static apiName = 'cephblockpools';
  static apiVersion = apiVersion;
  static isNamespaced = true;
}

export class CephFilesystemResource extends K8s.cluster.KubeObject {
  static kind = 'CephFilesystem';
  static apiName = 'cephfilesystems';
  static apiVersion = apiVersion;
  static isNamespaced = true;
}

export class CephObjectStoreResource extends K8s.cluster.KubeObject {
  static kind = 'CephObjectStore';
  static apiName = 'cephobjectstores';
  static apiVersion = apiVersion;
  static isNamespaced = true;
}
