// Keep ConfigModule.forRoot({ validationSchema }) from running Joi when the
// result graph is imported (mirrors worker.module.detection-lock-wiring.spec.ts).
// Nothing is booted: the checks read Nest metadata.
jest.mock('@nestjs/config', () => ({
  ConfigModule: {
    forRoot: jest.fn().mockReturnValue({ module: class MockConfigModule {} }),
  },
  ConfigService: jest.fn(),
}));

import { ResultModule } from '../result/result.module';
import { SecurityContextCacheService } from './security-context-cache.service';
import { SecurityContextModule } from './security-context.module';

const metadata = (key: string, module: unknown): unknown[] =>
  Reflect.getMetadata(key, module) ?? [];

describe('SecurityContextModule', () => {
  it('provides and exports the cache', () => {
    expect(metadata('providers', SecurityContextModule)).toContain(
      SecurityContextCacheService,
    );
    expect(metadata('exports', SecurityContextModule)).toContain(
      SecurityContextCacheService,
    );
  });

  it('ResultModule, which serves notifySecurityContextUpdated, takes its cache from it and builds none of its own', () => {
    expect(metadata('imports', ResultModule)).toContain(SecurityContextModule);
    expect(metadata('providers', ResultModule)).not.toContain(
      SecurityContextCacheService,
    );
    expect(metadata('exports', ResultModule)).toContain(SecurityContextModule);
  });
});
