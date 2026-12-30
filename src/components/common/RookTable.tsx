import { SimpleTable, Table } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React, { useMemo } from 'react';
import { formatAge, KubeObject } from '../../api/k8s';

export interface RookTableColumn<T> {
  label: string;
  /** Used for sorting, searching and filtering, and shown unless `render` is given. */
  value: (item: T) => string | number;
  render?: (item: T) => React.ReactNode;
  width?: string | number;
}

/** Sorts by creation time, which orders ages correctly where their text would not. */
export function ageColumn<T extends KubeObject>(): RookTableColumn<T> {
  return {
    label: 'Age',
    value: item => -new Date(item.metadata.creationTimestamp ?? 0).getTime(),
    render: item => formatAge(item.metadata.creationTimestamp),
    width: 'min-content',
  };
}

interface RookTableProps<T> {
  columns: RookTableColumn<T>[];
  data: T[];
}

/** A sortable table for the few rows of a section on a larger page. */
export function CompactTable<T extends KubeObject>({ columns, data }: RookTableProps<T>) {
  const tableColumns = useMemo(
    () =>
      columns.map(({ label, value, render, width }) => ({
        label,
        getter: render ?? value,
        sort: (item: T) => value(item),
        gridTemplate: width ?? 1,
      })),
    [columns]
  );
  return <SimpleTable columns={tableColumns} data={data} />;
}

/** A table that can be sorted, searched and filtered, for pages that list everything. */
export default function RookTable<T extends KubeObject>({ columns, data }: RookTableProps<T>) {
  const tableColumns = useMemo(
    () =>
      columns.map(({ label, value, render, width }) => {
        // A number that is rendered as something else is only there to sort by.
        const searchable = !(render && data.length > 0 && typeof value(data[0]) === 'number');
        return {
          id: label,
          header: label,
          accessorFn: value,
          gridTemplate: width ?? 1,
          enableGlobalFilter: searchable,
          enableColumnFilter: searchable,
          ...(render && {
            Cell: ({ row }: { row: { original: T } }) => <>{render(row.original)}</>,
          }),
        };
      }),
    [columns, data]
  );
  return <Table columns={tableColumns} data={data} enableFacetedValues />;
}
