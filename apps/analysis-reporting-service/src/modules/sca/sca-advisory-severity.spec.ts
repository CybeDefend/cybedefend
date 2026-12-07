import { Logger } from '@nestjs/common';
import { VulnerabilityOsvAffected } from '../../entities/osv/vulnerability-osv-affected.entity';
import { CvssCalculatorService } from '../cvss/cvss-calculator.service';
import { mapProjectContextToScoringContext } from '../cvss/security-context-mapper';
import {
  deriveEffectiveSeverity,
  resolveEffectiveSeverity,
} from '../cvss/severity-from-cvss';
import { ResultService } from '../result/result.service';
import {
  scaAdvisorySeverity,
  scaBaseSeverity,
  scaCvss4Base,
} from './sca-advisory-severity';
import { applyMalwareOverrides, isMalwareAdvisory } from './malware.util';
import { ScaService } from './sca.service';

const CVSS4_HIGH =
  'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N';
const CVSS3_CRITICAL = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H';

function affected(opts: {
  id?: string;
  pkg?: { type: string; score: string }[] | null;
  global?: { type: string; score: string }[] | null;
  databaseSpecific?: Record<string, any> | null;
}): VulnerabilityOsvAffected {
  return {
    severity: opts.pkg ?? null,
    vulnerability: {
      id: opts.id ?? 'GHSA-aaaa-bbbb-cccc',
      severities: opts.global ?? [],
      databaseSpecific: opts.databaseSpecific ?? null,
    },
  } as unknown as VulnerabilityOsvAffected;
}

// A context that lowers a network-exposed high vector.
const grpcContext = {
  environment: 'PROJECT_ENVIRONMENT_DEVELOPMENT',
  internetExposure: 'INTERNET_EXPOSURE_AIRGAPPED',
  dataClassification: 'DATA_CLASSIFICATION_PUBLIC',
  businessCriticality: 'BUSINESS_CRITICALITY_LOW',
  networkSegmentation: 'NETWORK_SEGMENTATION_SEGMENTED',
  handlesPii: false,
  handlesPaymentData: false,
  safetyCritical: false,
} as any;
const scoring = mapProjectContextToScoringContext(grpcContext);

describe('scaBaseSeverity', () => {
  it('prefers the package CVSS, then the global one, then DATABASE_SPECIFIC, then MEDIUM', () => {
    const pkg = scaBaseSeverity(
      affected({
        pkg: [{ type: 'CVSS_V3', score: CVSS3_CRITICAL }],
        global: [{ type: 'CVSS_V4', score: CVSS4_HIGH }],
      }),
    );
    expect(pkg.source).toBe('package');
    expect(pkg.severity).toBe('CRITICAL');

    const global = scaBaseSeverity(
      affected({ global: [{ type: 'CVSS_V4', score: CVSS4_HIGH }] }),
    );
    expect(global.source).toBe('global');
    expect(global.severity).toBe('HIGH');

    const dbSpecific = scaBaseSeverity(
      affected({ global: [{ type: 'DATABASE_SPECIFIC', score: 'low' }] }),
    );
    expect(dbSpecific).toEqual({
      severity: 'LOW',
      cvssScore: 0,
      source: 'database_specific',
    });

    expect(scaBaseSeverity(affected({}))).toEqual({
      severity: 'MEDIUM',
      cvssScore: 0,
      source: 'default',
    });
  });
});

describe('scaAdvisorySeverity', () => {
  const cvss = new CvssCalculatorService();
  let warnSpy: jest.SpyInstance;
  beforeAll(() => {
    warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });
  afterAll(() => warnSpy.mockRestore());

  it('a MAL- advisory is critical whatever its vector', () => {
    const mal = affected({
      id: 'MAL-2024-1',
      global: [
        {
          type: 'CVSS_V4',
          score:
            'CVSS:4.0/AV:P/AC:H/AT:P/PR:H/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N',
        },
      ],
    });
    expect(scaAdvisorySeverity(mal, null, cvss)).toBe('critical');
    expect(scaAdvisorySeverity(mal, scoring, cvss)).toBe('critical');
  });

  it('the security context lowers a high base vector', () => {
    const adv = affected({ global: [{ type: 'CVSS_V4', score: CVSS4_HIGH }] });
    expect(scaAdvisorySeverity(adv, null, cvss)).toBe('high');
    const env = cvss.applyEnvironmentalMetrics(CVSS4_HIGH, scoring);
    expect(env!.environmentalScore).toBeLessThan(7);
    const lowered = scaAdvisorySeverity(adv, scoring, cvss);
    expect(lowered).not.toBe('high');
    expect(lowered).toBe(
      env!.environmentalScore >= 4
        ? 'medium'
        : env!.environmentalScore > 0
          ? 'low'
          : 'none',
    );
  });

  it('an advisory with no CVSS keeps the level of its label, whatever the context', () => {
    // Its vector only stands for the label: the context must not move it.
    const labelled = affected({
      global: [{ type: 'DATABASE_SPECIFIC', score: 'HIGH' }],
    });
    expect(scaAdvisorySeverity(labelled, scoring, cvss)).toBe(
      scaAdvisorySeverity(labelled, null, cvss),
    );
    expect(scaAdvisorySeverity(labelled, scoring, cvss)).toBe('high');
  });

  it('falls back to the lower-cased base severity when no CVSS 4 base exists', () => {
    const noBase = { computeCvss4Base: () => null } as any;
    expect(
      scaAdvisorySeverity(
        affected({ global: [{ type: 'DATABASE_SPECIFIC', score: 'low' }] }),
        null,
        noBase,
      ),
    ).toBe('low');
  });

  it('scaCvss4Base reads the package vector before the global one', () => {
    const r = scaCvss4Base(
      affected({
        pkg: [{ type: 'CVSS_V4', score: CVSS4_HIGH }],
        global: [{ type: 'CVSS_V3', score: CVSS3_CRITICAL }],
      }),
      'HIGH',
      cvss,
    );
    expect(r?.vector).toBe(CVSS4_HIGH);
  });

  describe('contract', () => {
    // Drives the real delegating methods of ScaService and the real
    // ResultService.computeEnvironmentalForProject, without their collaborators.
    const scaService: any = Object.create(ScaService.prototype);
    scaService.cvssCalculator = cvss;
    scaService.logger = { debug: jest.fn(), warn: jest.fn() };
    const resultService: any = Object.create(ResultService.prototype);
    resultService.cvssCalculator = cvss;

    // Re-composes the ingestion steps by hand (the `isMalware ? 'CRITICAL'`
    // input to the CVSS 4 base, the env/base handling, the stored
    // effectiveSeverity and the malware overrides): a change to the SCA batch
    // handler must update this helper.
    async function ingest(adv: VulnerabilityOsvAffected, withContext: boolean) {
      resultService.securityContextCache = {
        get: jest.fn().mockResolvedValue(withContext ? grpcContext : null),
      };
      const isMalware = isMalwareAdvisory(adv.vulnerability as any);
      const { severity: raw } = scaService.getSeverityAndCvss(adv);
      const severity = isMalware ? 'CRITICAL' : raw;
      const base = scaService.computeCvss4FromAffected(adv, severity);
      let envScore: number | null = base?.baseScore ?? null;
      // A vector that only stands for the label is left as it is.
      if (base?.vector && base.source !== 'severity') {
        const env = await resultService.computeEnvironmentalForProject(
          'p1',
          base.vector,
        );
        if (env) envScore = env.environmentalScore;
      }
      const stored: any = {
        cvss4EnvironmentalScore: envScore,
        cvss4BaseScore: base?.baseScore ?? null,
        currentSeverity: severity.toLowerCase(),
        effectiveSeverity: deriveEffectiveSeverity(
          envScore,
          base?.baseScore ?? null,
        ),
      };
      applyMalwareOverrides(stored, adv.vulnerability as any);
      return stored;
    }

    const fixtures: Record<string, VulnerabilityOsvAffected> = {
      package: affected({ pkg: [{ type: 'CVSS_V3', score: CVSS3_CRITICAL }] }),
      global: affected({ global: [{ type: 'CVSS_V4', score: CVSS4_HIGH }] }),
      databaseSpecific: affected({
        global: [{ type: 'DATABASE_SPECIFIC', score: 'HIGH' }],
      }),
      defaulted: affected({}),
    };

    for (const [name, adv] of Object.entries(fixtures)) {
      for (const withContext of [false, true]) {
        it(`gives the level the SCA tab shows for the same detection: ${name}, context ${withContext}`, async () => {
          const stored = await ingest(adv, withContext);
          expect(resolveEffectiveSeverity(stored)).toBe(
            scaAdvisorySeverity(adv, withContext ? scoring : null, cvss),
          );
        });
      }
    }

    // A weak vector, so a malware level that came from the scores would be low.
    const weakVector = [
      {
        type: 'CVSS_V3',
        score: 'CVSS:3.1/AV:L/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N',
      },
    ];
    const malwareFixtures: Record<string, VulnerabilityOsvAffected> = {
      'MAL- id': affected({ id: 'MAL-1', global: weakVector }),
      'database_specific.malicious': affected({
        id: 'GHSA-mal-icio-usxx',
        global: weakVector,
        databaseSpecific: { malicious: true },
      }),
    };

    for (const [name, adv] of Object.entries(malwareFixtures)) {
      it(`malware (${name}): the check level is critical and ingestion stores critical`, async () => {
        const stored = await ingest(adv, true);
        expect(stored.effectiveSeverity).toBe('critical');
        expect(scaAdvisorySeverity(adv, scoring, cvss)).toBe('critical');
        expect(scaAdvisorySeverity(adv, null, cvss)).toBe('critical');
      });

      // KNOWN DIFFERENCE, not a bug of this module: resolveEffectiveSeverity
      // recomputes from the scores and ignores the stored effectiveSeverity,
      // so a weak-vector malware advisory reads lower there. The check keeps
      // malware critical by rule.
      it(`malware (${name}): known difference, resolveEffectiveSeverity reads the weak scores`, async () => {
        const stored = await ingest(adv, true);
        expect(resolveEffectiveSeverity(stored)).toBe('low');
      });
    }
  });
});
