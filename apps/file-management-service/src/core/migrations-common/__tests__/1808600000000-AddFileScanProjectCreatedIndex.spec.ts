import { Table, TableIndex } from 'typeorm';
import type { QueryRunner } from 'typeorm';
import { AddFileScanProjectCreatedIndex1808600000000 } from '../1808600000000-AddFileScanProjectCreatedIndex';
import { POSTGRES_BASELINE_AT } from '../../db/migration-tracks';

const INDEX = 'IDX_file_scan_project_created';

function fileScanTable(withIndex: boolean): Table {
  return new Table({
    name: 'file_scan',
    columns: [
      { name: 'id', type: 'varchar' },
      { name: 'projectId', type: 'varchar' },
      { name: 'createdAt', type: 'timestamp' },
    ],
    indices: withIndex
      ? [
          new TableIndex({
            name: INDEX,
            columnNames: ['projectId', 'createdAt'],
          }),
        ]
      : [],
  });
}

function runner(table: Table | undefined) {
  const createIndex = jest.fn().mockResolvedValue(undefined);
  const dropIndex = jest.fn().mockResolvedValue(undefined);
  const query = jest.fn().mockResolvedValue(undefined);
  const qr = {
    getTable: jest.fn().mockResolvedValue(table),
    createIndex,
    dropIndex,
    query,
  } as unknown as QueryRunner;
  return { qr, createIndex, dropIndex, query };
}

describe('AddFileScanProjectCreatedIndex1808600000000', () => {
  const migration = new AddFileScanProjectCreatedIndex1808600000000();

  it('is a common migration above the PostgreSQL baseline', () => {
    expect(1808600000000).toBeGreaterThan(POSTGRES_BASELINE_AT);
    expect(migration.name).toBe('AddFileScanProjectCreatedIndex1808600000000');
  });

  it('creates the (projectId, createdAt) index through the schema API', async () => {
    const { qr, createIndex, query } = runner(fileScanTable(false));
    await migration.up(qr);
    expect(createIndex).toHaveBeenCalledTimes(1);
    const [table, index] = createIndex.mock.calls[0] as [string, TableIndex];
    expect(table).toBe('file_scan');
    expect(index).toBeInstanceOf(TableIndex);
    expect(index.name).toBe(INDEX);
    expect(index.columnNames).toEqual(['projectId', 'createdAt']);
    expect(index.isUnique).toBe(false);
    // No engine-specific DDL.
    expect(query).not.toHaveBeenCalled();
  });

  it('is idempotent: does not create an index that already exists', async () => {
    const { qr, createIndex } = runner(fileScanTable(true));
    await migration.up(qr);
    expect(createIndex).not.toHaveBeenCalled();
  });

  it('drops the index on the way down', async () => {
    const { qr, dropIndex } = runner(fileScanTable(true));
    await migration.down(qr);
    expect(dropIndex).toHaveBeenCalledWith('file_scan', INDEX);
  });

  it('is idempotent: does not drop an index that is already gone', async () => {
    const { qr, dropIndex } = runner(fileScanTable(false));
    await migration.down(qr);
    expect(dropIndex).not.toHaveBeenCalled();
  });
});
