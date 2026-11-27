import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

const TABLE = 'file_scan';
const INDEX = 'IDX_file_scan_project_created';

/**
 * An index on file_scan (projectId, createdAt).
 *
 * A listing by `projectId IN (...) ORDER BY createdAt DESC` otherwise reads
 * every row of each project through the single-column projectId index and
 * sorts them; with the composite index each project is one ordered range
 * scan.
 *
 * TypeORM's schema API on both engines. On MySQL, InnoDB adds a secondary
 * index online by default (in place, concurrent DML allowed).
 *
 * Idempotent both ways: an index that already exists is not created again,
 * one that does not is not dropped (the existence read is TypeORM's
 * getTable, scoped to the current database / schema).
 */
export class AddFileScanProjectCreatedIndex1808600000000 implements MigrationInterface {
  name = 'AddFileScanProjectCreatedIndex1808600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable(TABLE);
    if (!table || table.indices.some((i) => i.name === INDEX)) return;
    await queryRunner.createIndex(
      TABLE,
      new TableIndex({ name: INDEX, columnNames: ['projectId', 'createdAt'] }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable(TABLE);
    if (!table || !table.indices.some((i) => i.name === INDEX)) return;
    await queryRunner.dropIndex(TABLE, INDEX);
  }
}
