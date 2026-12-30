import { SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { isRookCephPersistentVolume, unwrapKubeObject } from '../api/k8s';
import { useRookTranslation } from '../i18n';
import VolumeDetails from './VolumeDetails';

/** Added to Headlamp's PersistentVolume page when the volume uses a Rook-Ceph driver. */
export default function PVDetailSection({ resource }: { resource: unknown }) {
  const t = useRookTranslation();
  const pv = unwrapKubeObject(resource);
  if (!isRookCephPersistentVolume(pv)) return null;
  return (
    <SectionBox title={t('Rook-Ceph Volume Details')}>
      <VolumeDetails spec={pv.spec} />
    </SectionBox>
  );
}
