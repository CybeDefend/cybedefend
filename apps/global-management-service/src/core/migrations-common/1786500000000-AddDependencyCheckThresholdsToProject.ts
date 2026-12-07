import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * The per-project dependency check thresholds: the lowest severity that
 * blocks (default high), the days a package counts as brand new (default 30,
 * 0 = off) and the hours a version counts as recent (default 48, 0 = off).
 *
 * Portable schema API only (common migration, both engines); `query` is never
 * called. The defaults fill every existing row.
 */
export class AddDependencyCheckThresholdsToProject1786500000000 implements MigrationInterface {
  name = 'AddDependencyCheckThresholdsToProject1786500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'project',
      new TableColumn({
        name: 'dependencyCheckBlockSeverity',
        type: 'varchar',
        length: '16',
        isNullable: false,
        default: "'high'",
      }),
    );
    await queryRunner.addColumn(
      'project',
      new TableColumn({
        name: 'dependencyCheckNewPackageDays',
        type: 'int',
        isNullable: false,
        default: 30,
      }),
    );
    await queryRunner.addColumn(
      'project',
      new TableColumn({
        name: 'dependencyCheckRecentVersionHours',
        type: 'int',
        isNullable: false,
        default: 48,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn(
      'project',
      'dependencyCheckRecentVersionHours',
    );
    await queryRunner.dropColumn('project', 'dependencyCheckNewPackageDays');
    await queryRunner.dropColumn('project', 'dependencyCheckBlockSeverity');
  }
}
