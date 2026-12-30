import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  NameValueTable,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import {
  claimProvisioner,
  formatStorageType,
  isRookCephPersistentVolume,
  isRookCephProvisioner,
  PersistentVolumeClaim,
  storageTypeOf,
  unwrapKubeObject,
} from '../api/k8s';
import { StorageClassLink } from './common/links';
import VolumeDetails from './VolumeDetails';

const TITLE = 'Rook-Ceph Storage Details';

function BoundClaimSection({ volumeName }: { volumeName: string }) {
  const [volume] = K8s.ResourceClasses.PersistentVolume.useGet(volumeName);
  const pv = unwrapKubeObject(volume);
  if (!isRookCephPersistentVolume(pv)) return null;
  return (
    <SectionBox title={TITLE}>
      <VolumeDetails spec={pv.spec} />
    </SectionBox>
  );
}

/**
 * Added to Headlamp's PersistentVolumeClaim page when the claim is backed by Rook-Ceph.
 * Reads nothing but the bound volume, and not even that for claims of other provisioners.
 */
export default function PVCDetailSection({ resource }: { resource: unknown }) {
  const claim = unwrapKubeObject(resource) as PersistentVolumeClaim;
  const provisioner = claimProvisioner(claim);

  // Statically provisioned claims record no provisioner, so only the volume can tell.
  if (provisioner && !isRookCephProvisioner(provisioner)) return null;
  if (claim.spec?.volumeName) return <BoundClaimSection volumeName={claim.spec.volumeName} />;
  if (!provisioner) return null;

  return (
    <SectionBox title={TITLE}>
      <NameValueTable
        rows={[
          {
            name: 'Volume',
            value: <StatusLabel status="warning">Waiting for the CSI provisioner</StatusLabel>,
          },
          { name: 'Type', value: formatStorageType(storageTypeOf(provisioner)) },
          { name: 'Provisioner', value: provisioner },
          {
            name: 'Storage Class',
            value: <StorageClassLink name={claim.spec?.storageClassName} />,
          },
        ]}
      />
    </SectionBox>
  );
}
