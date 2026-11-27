import { parseDialect } from '@cybedefend/db-dialect';
import { createLiveDatabase, type LiveDatabase } from '../../db/live-database';
import { AddGeneratedReportsOrgCreatedIndex1846400000000 } from '../1846400000000-AddGeneratedReportsOrgCreatedIndex';

/**
 * LIVE spec of the common migration 1846400000000, on the engine
 * LIVE_DB_TYPE selects:
 *
 *   AR_REPORTS_ORG_INDEX_LIVE=1 LIVE_DB_TYPE=mysql \
 *     AR_REPORTS_ORG_INDEX_MYSQL_URL=mysql://root:password@127.0.0.1:3308 \
 *     pnpm exec jest --ci --runInBand src/core/migrations-common/__tests__/add-generated-reports-org-created-index.live.spec.ts
 *   AR_REPORTS_ORG_INDEX_LIVE=1 LIVE_DB_TYPE=postgres \
 *     AR_REPORTS_ORG_INDEX_PG_URL=postgres://postgres:postgres@127.0.0.1:5432 \
 *     pnpm exec jest --ci --runInBand src/core/migrations-common/__tests__/add-generated-reports-org-created-index.live.spec.ts
 *
 * The schema is built by the dialect's tracks (the migration runs there), then
 * the spec checks: generated_reports has the index on
 * (organizationId, createdAt) in that key order; `down` removes it and is
 * idempotent; `up` is idempotent and puts it back.
 */
const LIVE = process.env.AR_REPORTS_ORG_INDEX_LIVE === '1';
const describeLive = LIVE ? describe : describe.skip;

const TABLE = 'generated_reports';
const INDEX = 'IDX_generated_reports_org_created';

describeLive('AddGeneratedReportsOrgCreatedIndex on a real database', () => {
  jest.setTimeout(240_000);
  const HOOK_TIMEOUT = 240_000;
  const dialect = parseDialect(process.env.LIVE_DB_TYPE);
  let live: LiveDatabase;

  beforeAll(async () => {
    live = await createLiveDatabase({
      prefix: 'ar_reports_org_idx',
      envPrefix: 'AR_REPORTS_ORG_INDEX',
      dialect,
      migrations: 'track',
    });
  }, HOOK_TIMEOUT);

  afterAll(async () => {
    await live?.drop();
  }, HOOK_TIMEOUT);

  /** The columns of the index, in KEY order, read from the catalogs. */
  const indexColumns = async (): Promise<string[] | undefined> => {
    const rows: Array<{ col: string }> =
      dialect === 'postgres'
        ? await live.dataSource.query(
            `SELECT a.attname AS col
                 FROM pg_index i
                 JOIN pg_class c ON c.oid = i.indexrelid
                 JOIN pg_class t ON t.oid = i.indrelid
                 JOIN unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord) ON true
                 JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
                WHERE t.relname = $1 AND c.relname = $2
                ORDER BY k.ord`,
            [TABLE, INDEX],
          )
        : await live.dataSource.query(
            `SELECT COLUMN_NAME AS col
                 FROM INFORMATION_SCHEMA.STATISTICS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
                ORDER BY SEQ_IN_INDEX`,
            [TABLE, INDEX],
          );
    return rows.length ? rows.map((r) => r.col) : undefined;
  };

  it('generated_reports has the index on (organizationId, createdAt) after the tracks ran', async () => {
    expect(await indexColumns()).toEqual(['organizationId', 'createdAt']);
  });

  it('down removes the index, up is idempotent and puts it back', async () => {
    const migration = new AddGeneratedReportsOrgCreatedIndex1846400000000();
    const runner = live.dataSource.createQueryRunner();
    try {
      await migration.down(runner);
      expect(await indexColumns()).toBeUndefined();
      // down again: nothing to drop, no error.
      await migration.down(runner);

      await migration.up(runner);
      await migration.up(runner);
      expect(await indexColumns()).toEqual(['organizationId', 'createdAt']);
    } finally {
      await runner.release();
    }
  });
});
