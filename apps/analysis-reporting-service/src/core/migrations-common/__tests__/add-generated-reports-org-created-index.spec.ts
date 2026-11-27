import { QueryRunner, Table, TableIndex } from 'typeorm';
import { POSTGRES_BASELINE_AT } from '../../db/migration-tracks';
import { AddGeneratedReportsOrgCreatedIndex1846400000000 as Migration } from '../1846400000000-AddGeneratedReportsOrgCreatedIndex';

const TABLE = 'generated_reports';
const INDEX = 'IDX_generated_reports_org_created';

/**
 * Common migration: TypeORM's schema API only, so it runs on MySQL and
 * PostgreSQL. The fake runner records the calls; no SQL text is involved.
 */
const fakeRunner = (opts: { table: boolean; index: boolean }) => {
  const runner = {
    getTable: jest.fn(async (table: string) => {
      expect(table).toBe(TABLE);
      if (!opts.table) return undefined;
      return new Table({
        name: TABLE,
        indices: [
          new TableIndex({
            name: 'IDX_generated_reports_org_status_expires',
            columnNames: ['organizationId', 'status', 'expiresAt'],
          }),
          ...(opts.index
            ? [new TableIndex({ name: INDEX, columnNames: [] })]
            : []),
        ],
      });
    }),
    createIndex: jest.fn(async () => undefined),
    dropIndex: jest.fn(async () => undefined),
    query: jest.fn(async () => []),
  };
  return runner as unknown as QueryRunner & typeof runner;
};

describe('AddGeneratedReportsOrgCreatedIndex1846400000000', () => {
  it('runs after the PostgreSQL baseline', () => {
    expect(1846400000000).toBeGreaterThan(POSTGRES_BASELINE_AT);
    expect(new Migration().name).toBe(
      'AddGeneratedReportsOrgCreatedIndex1846400000000',
    );
  });

  it('creates the index on (organizationId, createdAt) when absent', async () => {
    const qr = fakeRunner({ table: true, index: false });
    await new Migration().up(qr);

    expect(qr.createIndex).toHaveBeenCalledWith(
      TABLE,
      new TableIndex({
        name: INDEX,
        columnNames: ['organizationId', 'createdAt'],
      }),
    );
    expect(qr.query).not.toHaveBeenCalled();
  });

  it('creates nothing when the index or the table is already there or missing', async () => {
    const present = fakeRunner({ table: true, index: true });
    await new Migration().up(present);
    expect(present.createIndex).not.toHaveBeenCalled();

    const noTable = fakeRunner({ table: false, index: false });
    await new Migration().up(noTable);
    expect(noTable.createIndex).not.toHaveBeenCalled();
  });

  it('down drops the index only when present', async () => {
    const present = fakeRunner({ table: true, index: true });
    await new Migration().down(present);
    expect(present.dropIndex).toHaveBeenCalledWith(TABLE, INDEX);

    const absent = fakeRunner({ table: true, index: false });
    await new Migration().down(absent);
    expect(absent.dropIndex).not.toHaveBeenCalled();
  });
});
