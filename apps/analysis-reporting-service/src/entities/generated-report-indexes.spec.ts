import { getMetadataArgsStorage } from 'typeorm';
import { GeneratedReport } from './generated-report.entity';

type EntityClass = new (...args: never[]) => unknown;

function resolveColumns(
  entity: EntityClass,
  columns: unknown,
): string[] | undefined {
  const cols =
    typeof columns === 'function'
      ? (columns as (o?: unknown) => unknown)(
          (entity as { prototype: unknown }).prototype,
        )
      : columns;
  return Array.isArray(cols) ? (cols as string[]) : undefined;
}

function hasCompositeIndex(entity: EntityClass, expected: string[]): boolean {
  const indices = getMetadataArgsStorage().indices.filter(
    (i) => i.target === entity,
  );
  return indices.some((i) => {
    const cols = resolveColumns(entity, i.columns);
    return (
      Array.isArray(cols) &&
      cols.length === expected.length &&
      cols.every((c, idx) => c === expected[idx])
    );
  });
}

describe('GeneratedReport — org-wide listing indexes', () => {
  // The org-wide listing orders by createdAt DESC, which is NOT
  // in IDX_generated_reports_org_status_expires: org-prefix scan + filesort.
  it('declares a composite index on (organizationId, createdAt)', () => {
    expect(
      hasCompositeIndex(GeneratedReport, ['organizationId', 'createdAt']),
    ).toBe(true);
  });

  it('keeps the quota/purge index', () => {
    expect(
      hasCompositeIndex(GeneratedReport, [
        'organizationId',
        'status',
        'expiresAt',
      ]),
    ).toBe(true);
  });
});
