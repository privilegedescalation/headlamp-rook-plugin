import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { CephObjectStore, formatAge, formatRedundancy } from '../api/k8s';
import { useRookCephContext } from '../api/RookCephDataContext';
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
      <button type="button" aria-label={`Copy endpoint ${url}`} onClick={copy}>
        Copy
      </button>{' '}
      <span role="status">{message}</span>
    </div>
  );
}

function ObjectStoreDetails({ store }: { store: CephObjectStore }) {
  const { spec, status, metadata } = store;
  const endpoints = [...(status?.endpoints?.secure ?? []), ...(status?.endpoints?.insecure ?? [])];
  return (
    <>
      <SectionBox title="Object Store">
        <NameValueTable
          rows={[
            { name: 'Name', value: <CustomResourceLink plural="cephobjectstores" item={store} /> },
            { name: 'Namespace', value: metadata.namespace ?? '—' },
            { name: 'Phase', value: <PhaseLabel phase={status?.phase} /> },
            { name: 'Metadata Pool', value: formatRedundancy(spec?.metadataPool) },
            { name: 'Data Pool', value: formatRedundancy(spec?.dataPool) },
            { name: 'Age', value: formatAge(metadata.creationTimestamp) },
          ]}
        />
      </SectionBox>
      <SectionBox title="Gateway">
        <NameValueTable
          rows={[
            { name: 'Port', value: String(spec?.gateway?.port ?? '—') },
            { name: 'Secure Port', value: String(spec?.gateway?.securePort ?? '—') },
            { name: 'Instances', value: String(spec?.gateway?.instances ?? '—') },
            {
              name: 'Endpoints',
              value: [...new Set(endpoints)].map(url => <Endpoint key={url} url={url} />),
              hide: endpoints.length === 0,
            },
          ]}
        />
      </SectionBox>
      <InfoSection title="Status Info" info={status?.info} />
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
