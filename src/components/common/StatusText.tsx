import { StatusLabel } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { healthToStatus, phaseToStatus } from '../../api/k8s';

export function PhaseLabel({ phase }: { phase: string | undefined }) {
  return <StatusLabel status={phaseToStatus(phase)}>{phase ?? 'Unknown'}</StatusLabel>;
}

export function HealthLabel({ health }: { health: string | undefined }) {
  return <StatusLabel status={healthToStatus(health)}>{health ?? 'Unknown'}</StatusLabel>;
}
