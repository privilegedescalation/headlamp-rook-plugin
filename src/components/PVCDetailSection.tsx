import { K8s } from '@kinvolk/headlamp-plugin/lib';
import {
  NameValueTable,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { sourceCluster } from '../api/ClusterScope';
import {
  claimProvisioner,
  formatStorageType,
  isRookCephPersistentVolume,
  isRookCephProvisioner,
  PersistentVolumeClaim,
  storageTypeOf,
  unwrapKubeObject,
} from '../api/k8s';
import { useRookTranslation } from '../i18n';
import { StorageClassLink } from './common/links';
import VolumeDetails from './VolumeDetails';

const TITLE = 'Rook-Ceph Storage Details';

function BoundClaimSection({
  volumeName,
  cluster,
  known,
}: {
  volumeName: string;
  cluster?: string;
  known: boolean;
}) {
  const t = useRookTranslation();
  const [volume, error] = K8s.ResourceClasses.PersistentVolume.useGet(volumeName, undefined, {
    cluster,
  });
  if (error && known) {
    const message =
      error.status === 403
        ? 'No permission to read the bound PersistentVolume'
        : error.status === 404
        ? 'Bound PersistentVolume not found'
        : 'Could not read the bound PersistentVolume';
    return (
      <SectionBox title={t(TITLE)}>
        <StatusLabel status="warning">{t(message)}</StatusLabel>
      </SectionBox>
    );
  }
  const pv = unwrapKubeObject(volume);
  if (!isRookCephPersistentVolume(pv)) return null;
  return (
    <SectionBox title={t(TITLE)}>
      <VolumeDetails spec={pv.spec} />
    </SectionBox>
  );
}

/**
 * Added to Headlamp's PersistentVolumeClaim page when the claim is backed by Rook-Ceph.
 * Reads nothing but the bound volume, and not even that for claims of other provisioners.
 */
export default function PVCDetailSection({ resource }: { resource: unknown }) {
  const t = useRookTranslation();
  const claim = unwrapKubeObject(resource) as PersistentVolumeClaim;
  const provisioner = claimProvisioner(claim);

  // Statically provisioned claims record no provisioner, so only the volume can tell.
  if (provisioner && !isRookCephProvisioner(provisioner)) return null;
  if (claim.spec?.volumeName)
    return (
      <BoundClaimSection
        key={JSON.stringify([sourceCluster(resource), claim.spec.volumeName])}
        cluster={sourceCluster(resource)}
        known={!!provisioner}
        volumeName={claim.spec.volumeName}
      />
    );
  if (!provisioner) return null;

  return (
    <SectionBox title={t(TITLE)}>
      <NameValueTable
        rows={[
          {
            name: t('Volume'),
            value: <StatusLabel status="warning">Waiting for the CSI provisioner</StatusLabel>,
          },
          { name: t('Type'), value: formatStorageType(storageTypeOf(provisioner)) },
          { name: t('Provisioner'), value: provisioner },
          {
            name: t('Storage Class'),
            value: <StorageClassLink name={claim.spec?.storageClassName} />,
          },
        ]}
      />
    </SectionBox>
  );
}
