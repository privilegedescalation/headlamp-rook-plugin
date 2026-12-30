import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { ActionButton } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React, { createContext, useContext, useState } from 'react';
import { RookLanguage, useRookTranslation } from '../i18n';

const Context = createContext<string | undefined>(undefined);
export const useSourceCluster = () => useContext(Context);

export function sourceCluster(resource: unknown): string | undefined {
  return resource &&
    typeof resource === 'object' &&
    'cluster' in resource &&
    typeof resource.cluster === 'string'
    ? resource.cluster
    : undefined;
}

/** Detail extensions can belong to a drawer on a different cluster from the active URL. */
export function ResourceScope({
  resource,
  children,
}: React.PropsWithChildren<{ resource: unknown }>) {
  const cluster = sourceCluster(resource);
  return (
    <Context.Provider key={cluster} value={cluster}>
      <RookLanguage>{children}</RookLanguage>
    </Context.Provider>
  );
}

// Older hosts expose the same selection through useClusterGroup.
const useSelection =
  K8s.useSelectedClusters ??
  (K8s as { useClusterGroup?: () => string[] }).useClusterGroup ??
  (() => []);

export function ClusterScope({ children }: React.PropsWithChildren) {
  const t = useRookTranslation();
  const selected = useSelection();
  const current = K8s.useCluster();
  const [choice, setChoice] = useState('');
  const cluster = selected.includes(choice) ? choice : selected[0] || current || undefined;
  return (
    <>
      <ActionButton
        icon="mdi:refresh"
        description={t('Reload Rook data')}
        longDescription={t('Reload this page to reconnect watches')}
        onClick={() => window.location.reload()}
      />{' '}
      {selected.length > 1 && (
        <label>
          {t('Kubernetes cluster')}{' '}
          <select value={cluster} onChange={event => setChoice(event.target.value)}>
            {selected.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Context.Provider key={cluster} value={cluster}>
        {children}
      </Context.Provider>
    </>
  );
}
