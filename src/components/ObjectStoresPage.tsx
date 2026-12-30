import {
  ActionButton,
  NameValueTable,
  SectionBox,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { CephObjectStore, formatAge, formatRedundancy } from '../api/k8s';
import { useRookCephContext } from '../api/RookCephDataContext';
import { useRookTranslation } from '../i18n';
import InfoSection from './common/InfoSection';
import { CustomResourceLink } from './common/links';
import ResourceListPage from './common/ResourceListPage';
import { ageColumn, RookTableColumn } from './common/RookTable';
import { PhaseLabel } from './common/StatusText';

const COLUMNS: RookTableColumn<CephObjectStore>[] = [
  { label: 'Namespace', value: o => o.metadata.namespace ?? '—' },
  {
    label: 'Phase',
    value: o => o.status?.phase ?? 'Unknown',
    render: o => <PhaseLabel phase={o.status?.phase} />,
  },
  { label: 'Port', value: o => o.spec?.gateway?.port ?? '—' },
  { label: 'Secure Port', value: o => o.spec?.gateway?.securePort ?? '—' },
  { label: 'Instances', value: o => o.spec?.gateway?.instances ?? '—' },
  ageColumn(),
];

function Endpoint({ url }: { url: string }) {
  const t = useRookTranslation();
  const [message, setMessage] = React.useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Copied');
    } catch {
      setMessage('Copy failed. Select the address to copy it manually.');
    }
  }
  return (
    <div>
      <code>{url}</code>{' '}
      <ActionButton
        description={t('Copy endpoint') + ' ' + url}
        icon="mdi:content-copy"
        onClick={copy}
      />{' '}
      <span role="status">{message && t(message)}</span>
    </div>
  );
}

function ObjectStoreDetails({ store }: { store: CephObjectStore }) {
  const t = useRookTranslation();
  const { spec, status, metadata } = store;
  const endpoints = [...(status?.endpoints?.secure ?? []), ...(status?.endpoints?.insecure ?? [])];
  return (
    <>
      <SectionBox title={t('Object Store')}>
        <NameValueTable
          rows={[
            {
              name: t('Name'),
              value: <CustomResourceLink plural="cephobjectstores" item={store} />,
            },
            { name: t('Namespace'), value: metadata.namespace ?? '—' },
            { name: t('Phase'), value: <PhaseLabel phase={status?.phase} /> },
            { name: t('Metadata Pool'), value: formatRedundancy(spec?.metadataPool) },
            { name: t('Data Pool'), value: formatRedundancy(spec?.dataPool) },
            { name: t('Age'), value: formatAge(metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <SectionBox title={t('Gateway')}>
        <NameValueTable
          rows={[
            { name: t('Port'), value: String(spec?.gateway?.port ?? '—') },
            { name: t('Secure Port'), value: String(spec?.gateway?.securePort ?? '—') },
            { name: t('Instances'), value: String(spec?.gateway?.instances ?? '—') },
            {
              name: t('Endpoints'),
              value: [...new Set(endpoints)].map(url => <Endpoint key={url} url={url} />),
              hide: endpoints.length === 0,
            },
          ]}
        />
      </SectionBox>
      <InfoSection title={t('Status Info')} info={status?.info} />
    </>
  );
}

export default function ObjectStoresPage() {
  const { objectStores } = useRookCephContext();
  return (
    <ResourceListPage
      title="Object Stores"
      items={objectStores}
      resources={['cephobjectstores']}
      emptyMessage="No CephObjectStore resources found."
      columns={COLUMNS}
      renderDetails={store => <ObjectStoreDetails store={store} />}
    />
  );
}
