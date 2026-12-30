import { Loader, NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React, { useMemo, useState } from 'react';
import { KubeObject, objectKey } from '../../api/k8s';
import { ResourceName, useRookCephContext } from '../../api/RookCephDataContext';
import DataErrors from './DataErrors';
import DetailsDialog from './DetailsDialog';
import RookTable, { RookTableColumn } from './RookTable';

interface ResourceListPageProps<T> {
  title: string;
  items: T[];
  /** The lists this page depends on; the first one supplies `items`. */
  resources: [ResourceName, ...ResourceName[]];
  /** Shown when the list loaded and is empty. */
  emptyMessage: string;
  /** Columns after "Name", which opens the details dialog. */
  columns: RookTableColumn<T>[];
  renderDetails: (item: T) => React.ReactNode;
}

/** A list of resources with a dialog for the details of each one. */
export default function ResourceListPage<T extends KubeObject>({
  title,
  items,
  resources,
  emptyMessage,
  columns,
  renderDetails,
}: ResourceListPageProps<T>) {
  const { loading, errors } = useRookCephContext();
  // Remembering the key rather than the object keeps an open dialog up to date.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = items.find(item => objectKey(item) === selectedKey);

  const allColumns = useMemo<RookTableColumn<T>[]>(
    () => [
      {
        label: 'Name',
        value: item => item.metadata.name,
        render: item => (
          <button
            type="button"
            onClick={() => setSelectedKey(objectKey(item))}
            style={{
              background: 'none',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              font: 'inherit',
              padding: 0,
              textAlign: 'left',
              textDecoration: 'underline',
            }}
          >
            {item.metadata.name}
          </button>
        ),
        width: 'auto',
      },
      ...columns,
    ],
    [columns]
  );

  if (loading) return <Loader title={`Loading ${title}`} />;

  const relevantErrors = errors.filter(e => resources.includes(e.resource));
  const listFailed = relevantErrors.some(e => e.resource === resources[0]);

  return (
    <>
      <DataErrors errors={relevantErrors} />
      {!listFailed && (
        <SectionBox title={`${title} (${items.length})`} headerProps={{ headerStyle: 'main' }}>
          {items.length > 0 ? (
            <RookTable columns={allColumns} data={items} />
          ) : (
            <NameValueTable rows={[{ name: 'Status', value: emptyMessage }]} />
          )}
        </SectionBox>
      )}
      {selected && (
        <DetailsDialog title={selected.metadata.name} onClose={() => setSelectedKey(null)}>
          {renderDetails(selected)}
        </DetailsDialog>
      )}
    </>
  );
}
