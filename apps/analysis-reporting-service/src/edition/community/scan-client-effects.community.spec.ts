import type { Provider } from '@nestjs/common';
import {
  SCAN_CLIENT_EFFECTS,
  type ScanClientEffects,
} from '../ports/scan-client-effects.port';
import { bindingToken } from '../merge-bindings';
import { KEEP_SCAN_CLIENT_EFFECTS } from './scan-client-effects.community';

type EditionImportsModule = typeof import('../edition-imports');

async function bindingsFor(edition: string): Promise<Provider[]> {
  const saved = process.env.CYBEDEFEND_EDITION;
  process.env.CYBEDEFEND_EDITION = edition;
  try {
    let mod: EditionImportsModule | undefined;
    await jest.isolateModulesAsync(async () => {
      mod = await import('../edition-imports');
    });
    return (mod as EditionImportsModule).editionBindings();
  } finally {
    if (saved === undefined) delete process.env.CYBEDEFEND_EDITION;
    else process.env.CYBEDEFEND_EDITION = saved;
  }
}

/**
 * SCAN_CLIENT_EFFECTS is bound in every edition. The Community Edition never
 * withholds a scan's notifications or issues, whoever started the scan.
 */
describe('SCAN_CLIENT_EFFECTS bindings', () => {
  it('binds a policy that keeps every client effect in the Community Edition', async () => {
    const binding = (await bindingsFor('community')).find(
      (provider) => bindingToken(provider) === SCAN_CLIENT_EFFECTS,
    );
    // isolateModules loads its own copy of the policy object.
    expect(Object.keys(binding as object).sort()).toEqual([
      'provide',
      'useValue',
    ]);
    const policy = (binding as { useValue: ScanClientEffects }).useValue;
    for (const initializerUserId of [
      'user-1',
      'any-prefix:user@example.org',
      '',
      null,
      undefined,
    ]) {
      expect(policy.suppressClientEffects({ initializerUserId })).toBe(false);
      expect(
        KEEP_SCAN_CLIENT_EFFECTS.suppressClientEffects({ initializerUserId }),
      ).toBe(false);
    }
  });
});
