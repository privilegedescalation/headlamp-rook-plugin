/** Links from plugin pages to Headlamp's own pages for the same objects. */

import { Link } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { KubeObject, ROOK_CEPH_API_GROUP } from '../../api/k8s';

export function NodeLink({ name }: { name: string | undefined }) {
  if (!name) return <>—</>;
  return (
    <Link routeName="node" params={{ name }}>
      {name}
    </Link>
  );
}

export function PodLink({ pod }: { pod: KubeObject }) {
  const { name, namespace } = pod.metadata;
  return (
    <Link routeName="Pod" params={{ name, namespace }}>
      {name}
    </Link>
  );
}

export function ClaimLink({ claim }: { claim: { name: string; namespace?: string } | undefined }) {
  if (!claim) return <>—</>;
  const { name, namespace } = claim;
  return (
    <Link routeName="persistentVolumeClaim" params={{ name, namespace }}>
      {namespace}/{name}
    </Link>
  );
}

export function StorageClassLink({ name }: { name: string | undefined }) {
  if (!name) return <>—</>;
  return (
    <Link routeName="storageClass" params={{ name }}>
      {name}
    </Link>
  );
}

export function PersistentVolumeLink({ name }: { name: string }) {
  return (
    <Link routeName="persistentVolume" params={{ name }}>
      {name}
    </Link>
  );
}

/** Links to the generic page Headlamp has for a Rook custom resource. */
export function CustomResourceLink({ plural, item }: { plural: string; item: KubeObject }) {
  const { name, namespace } = item.metadata;
  return (
    <Link
      routeName="customresource"
      params={{ crd: `${plural}.${ROOK_CEPH_API_GROUP}`, namespace, crName: name }}
    >
      {name}
    </Link>
  );
}
