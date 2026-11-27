import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

const TABLE = 'generated_reports';
const INDEX = 'IDX_generated_reports_org_created';

/**
 * An index on generated_reports (organizationId, createdAt).
 *
 * An organisation-wide listing filters on organizationId and orders by
 * createdAt DESC. IDX_generated_reports_org_status_expires (organizationId,
 * status, expiresAt) serves the filter but not the order, so the database
 * read the organisation's rows and sorted them; this index serves both.
 *
 * TypeORM's schema API, so it runs on MySQL and PostgreSQL. Idempotent both
 * ways: an index that already exists is not created again, one that does not
 * is not dropped (getTable reads the current database / schema only).
 */
export class AddGeneratedReportsOrgCreatedIndex1846400000000 implements MigrationInterface {
  name = 'AddGeneratedReportsOrgCreatedIndex1846400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable(TABLE);
    if (!table || table.indices.some((i) => i.name === INDEX)) return;
    await queryRunner.createIndex(
      TABLE,
      new TableIndex({
        name: INDEX,
        columnNames: ['organizationId', 'createdAt'],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable(TABLE);
    if (!table || !table.indices.some((i) => i.name === INDEX)) return;
    await queryRunner.dropIndex(TABLE, INDEX);
  }
}
