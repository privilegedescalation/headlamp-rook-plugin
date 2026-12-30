import React from 'react';

/** A column as this plugin contributes it to one of Headlamp's own tables. */
export interface ContributedColumn {
  label: string;
  /** Returns null for rows that do not belong to this plugin. */
  getValue: (item: unknown) => string | null;
}

/** The parts of Headlamp's column types that matter when merging. */
interface ExistingColumn {
  label: string;
  getValue?: (item: unknown) => unknown;
  /** Older form of getValue, which may also return an element. */
  getter?: (item: unknown) => unknown;
  /** Name of a property to show. */
  datum?: string;
  render?: (item: unknown) => React.ReactNode;
}

function isExistingColumn(column: unknown): column is ExistingColumn {
  return typeof column === 'object' && column !== null && 'label' in column;
}

function existingValue(column: ExistingColumn, item: unknown): unknown {
  if (column.getValue) return column.getValue(item);
  if (column.getter) return column.getter(item);
  if (column.datum) return (item as Record<string, unknown>)[column.datum];
  return null;
}

/**
 * Adds columns to a table, sharing a column when another plugin already added one with
 * the same label. A shared cell shows this plugin's value for its own rows and leaves
 * the other rows, and everything else about the column, to the existing definition.
 */
export function mergeColumns<T>(existing: T[], contributed: ContributedColumn[]): T[] {
  const result: unknown[] = [...existing];
  for (const { label, getValue } of contributed) {
    const index = result.findIndex(column => isExistingColumn(column) && column.label === label);
    if (index === -1) {
      result.push({
        label,
        getValue,
        render: (item: unknown) => <span>{getValue(item) ?? '—'}</span>,
      });
      continue;
    }
    const previous = result[index] as ExistingColumn;
    result[index] = {
      ...previous,
      // Superseded by getValue; Headlamp accepts only one of the three.
      getter: undefined,
      datum: undefined,
      getValue: (item: unknown) => getValue(item) ?? existingValue(previous, item),
      render: (item: unknown) => {
        const value = getValue(item);
        if (value !== null) return <span>{value}</span>;
        return previous.render
          ? previous.render(item)
          : (existingValue(previous, item) as React.ReactNode) ?? null;
      },
    };
  }
  return result as T[];
}
