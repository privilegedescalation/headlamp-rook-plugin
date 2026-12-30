import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  blockClass,
  blockVolume,
  bucketClass,
  otherClass,
  otherVolume,
  staticVolume,
} from '../../test/fixtures';
import { mergeColumns } from './mergeColumns';
import { PERSISTENT_VOLUME_COLUMNS, STORAGE_CLASS_COLUMNS } from './storageColumns';

interface TestColumn {
  label: string;
  getValue: (item: unknown) => unknown;
  render: (item: unknown) => React.ReactNode;
  [other: string]: unknown;
}

const text = (node: React.ReactNode) => renderToStaticMarkup(<>{node}</>).replace(/<[^>]*>/g, '');

function merged(existing: unknown[], contributed = STORAGE_CLASS_COLUMNS) {
  const columns = mergeColumns(existing, contributed) as TestColumn[];
  return (label: string) => columns.find(c => c.label === label)!;
}

describe('column values', () => {
  const values = (columns: typeof STORAGE_CLASS_COLUMNS, item: unknown) =>
    columns.map(c => c.getValue({ jsonData: item }));

  it('describes Rook StorageClasses and nothing else', () => {
    expect(values(STORAGE_CLASS_COLUMNS, blockClass)).toEqual([
      'RBD',
      'replicated-pool',
      'rook-ceph',
    ]);
    expect(values(STORAGE_CLASS_COLUMNS, bucketClass)).toEqual([
      'Bucket',
      'objects (object store)',
      'rook-ceph',
    ]);
    const foreign = { ...otherClass, parameters: { pool: 'not-ours', clusterID: 'x' } };
    expect(values(STORAGE_CLASS_COLUMNS, foreign)).toEqual([null, null, null]);
  });

  it('describes Rook volumes and nothing else', () => {
    expect(values(PERSISTENT_VOLUME_COLUMNS, blockVolume)).toEqual(['RBD', 'replicated-pool']);
    expect(values(PERSISTENT_VOLUME_COLUMNS, staticVolume)).toEqual([
      'CephFS',
      'shared-fs (filesystem)',
    ]);
    expect(values(PERSISTENT_VOLUME_COLUMNS, otherVolume)).toEqual([null, null]);
  });
});

describe('mergeColumns', () => {
  it('appends new columns after the existing ones', () => {
    const name = { label: 'Name', getValue: () => 'n' };
    const columns = mergeColumns<unknown>(['namespace', name], STORAGE_CLASS_COLUMNS);
    expect(columns.slice(0, 2)).toEqual(['namespace', name]);
    expect(columns).toHaveLength(5);
    expect(text((columns[2] as TestColumn).render(blockClass))).toBe('RBD');
    expect(text((columns[2] as TestColumn).render(otherClass))).toBe('—');
  });

  it('shares a column with another plugin and keeps its other properties', () => {
    const pool = merged([
      {
        label: 'Pool',
        id: 'pool',
        gridTemplate: 2,
        getValue: () => 'theirs',
        render: () => <b>theirs!</b>,
      },
    ])('Pool');
    expect(pool).toMatchObject({ id: 'pool', gridTemplate: 2 });
    expect([pool.getValue(blockClass), text(pool.render(blockClass))]).toEqual([
      'replicated-pool',
      'replicated-pool',
    ]);
    expect([pool.getValue(otherClass), text(pool.render(otherClass))]).toEqual([
      'theirs',
      'theirs!',
    ]);
  });

  it.each([
    ['getValue', { getValue: () => 'theirs' }],
    ['getter', { getter: () => 'theirs' }],
    ['datum', { datum: 'pool' }],
    ['nothing', {}],
  ])('does not need a render function when the column has %s', (kind, definition) => {
    const pool = merged([{ label: 'Pool', ...definition }])('Pool');
    const expected = kind === 'nothing' ? '' : 'theirs';
    expect(text(pool.render({ ...otherClass, pool: 'theirs' }))).toBe(expected);
  });
});
