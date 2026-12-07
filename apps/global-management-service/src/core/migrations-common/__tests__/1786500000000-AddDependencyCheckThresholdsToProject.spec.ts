import type { QueryRunner, TableColumn } from 'typeorm';
import { AddDependencyCheckThresholdsToProject1786500000000 } from '../1786500000000-AddDependencyCheckThresholdsToProject';

/**
 * The common migration adds the three dependency check thresholds through the
 * schema API only; `query` is never called (the engine renders it).
 */
describe('AddDependencyCheckThresholdsToProject1786500000000', () => {
  function double() {
    const added: { table: string; column: TableColumn }[] = [];
    const dropped: { table: string; column: string }[] = [];
    const query = jest.fn();
    const runner = {
      addColumn: jest.fn(async (table: string, column: TableColumn) => {
        added.push({ table, column });
      }),
      dropColumn: jest.fn(async (table: string, column: string) => {
        dropped.push({ table, column });
      }),
      query,
    } as unknown as QueryRunner;
    return { runner, added, dropped, query };
  }

  it('adds the three NOT NULL columns with their defaults, schema API only', async () => {
    const { runner, added, query } = double();

    await new AddDependencyCheckThresholdsToProject1786500000000().up(runner);

    expect(added.map((a) => a.table)).toEqual([
      'project',
      'project',
      'project',
    ]);
    const [sev, days, hours] = added.map((a) => a.column);
    expect(sev.name).toBe('dependencyCheckBlockSeverity');
    expect(sev.type).toBe('varchar');
    expect(String(sev.length)).toBe('16');
    expect(sev.isNullable).toBe(false);
    expect(sev.default).toBe("'high'");
    expect(days.name).toBe('dependencyCheckNewPackageDays');
    expect(days.type).toBe('int');
    expect(days.isNullable).toBe(false);
    expect(String(days.default)).toBe('30');
    expect(hours.name).toBe('dependencyCheckRecentVersionHours');
    expect(hours.type).toBe('int');
    expect(hours.isNullable).toBe(false);
    expect(String(hours.default)).toBe('48');
    expect(query).not.toHaveBeenCalled();
  });

  it('drops them on the way down', async () => {
    const { runner, dropped } = double();

    await new AddDependencyCheckThresholdsToProject1786500000000().down(runner);

    expect(dropped.map((d) => d.column).sort()).toEqual([
      'dependencyCheckBlockSeverity',
      'dependencyCheckNewPackageDays',
      'dependencyCheckRecentVersionHours',
    ]);
    expect(dropped.every((d) => d.table === 'project')).toBe(true);
  });
});
