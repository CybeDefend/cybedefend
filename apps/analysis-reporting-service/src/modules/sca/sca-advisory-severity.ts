import { VulnerabilityOsvAffected } from '../../entities/osv/vulnerability-osv-affected.entity';
import {
  Cvss4BaseResult,
  CvssCalculatorService,
  SecurityContextForScoring,
} from '../cvss/cvss-calculator.service';
import {
  EffectiveSeverity,
  deriveEffectiveSeverity,
} from '../cvss/severity-from-cvss';
import { isMalwareAdvisory, MALWARE_EFFECTIVE_SEVERITY } from './malware.util';
import {
  calculateCvssScoreFromSeverityArray,
  calculateOsvCvssScore,
} from './sca.utils';

/** What `mapProjectContextToScoringContext` returns. */
export type ScoringContext = SecurityContextForScoring;

export type ScaBaseSeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
/** Which rule produced the base severity (callers log from it). */
export type ScaBaseSeveritySource =
  | 'package'
  | 'global'
  | 'database_specific'
  | 'default';

export interface ScaBaseSeverity {
  severity: ScaBaseSeverityLevel;
  cvssScore: number;
  source: ScaBaseSeveritySource;
}

const TEXT_LEVELS: ScaBaseSeverityLevel[] = [
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
];

function levelOfScore(score: number): ScaBaseSeverityLevel {
  if (score >= 9.0) return 'CRITICAL';
  if (score >= 7.0) return 'HIGH';
  if (score >= 4.0) return 'MEDIUM';
  return 'LOW';
}

/**
 * Base severity of an advisory for one affected package: the package's own
 * CVSS, else the advisory's global CVSS, else its text severity, else MEDIUM.
 */
export function scaBaseSeverity(
  affected: VulnerabilityOsvAffected,
): ScaBaseSeverity {
  const osv = affected.vulnerability;

  const packageScore = calculateCvssScoreFromSeverityArray(affected.severity);
  if (packageScore > 0) {
    return {
      severity: levelOfScore(packageScore),
      cvssScore: packageScore,
      source: 'package',
    };
  }

  const globalScore = calculateOsvCvssScore(osv);
  if (globalScore > 0) {
    return {
      severity: levelOfScore(globalScore),
      cvssScore: globalScore,
      source: 'global',
    };
  }

  const text = osv.severities
    ?.find((s) => s.type === 'DATABASE_SPECIFIC')
    ?.score?.toUpperCase();
  if (text && (TEXT_LEVELS as string[]).includes(text)) {
    return {
      severity: text as ScaBaseSeverityLevel,
      cvssScore: 0,
      source: 'database_specific',
    };
  }

  return { severity: 'MEDIUM', cvssScore: 0, source: 'default' };
}

/**
 * CVSS 4.0 base of an affected entry: the package's vector first, then the
 * advisory's global one, converted from CVSS 3 or taken from the severity.
 */
export function scaCvss4Base(
  affected: VulnerabilityOsvAffected,
  severity: string,
  cvss: CvssCalculatorService,
): Cvss4BaseResult | null {
  const cvss4Sev = affected.severity?.find((s) => s.type === 'CVSS_V4');
  const cvss3Sev = affected.severity?.find((s) => s.type === 'CVSS_V3');
  const osv = affected.vulnerability;
  const globalCvss4 = osv?.severities?.find((s) => s.type === 'CVSS_V4');
  const globalCvss3 = osv?.severities?.find((s) => s.type === 'CVSS_V3');

  return cvss.computeCvss4Base({
    cvss4Vector: cvss4Sev?.score ?? globalCvss4?.score ?? null,
    cvss3Vector: cvss3Sev?.score ?? globalCvss3?.score ?? null,
    severity,
  });
}

/**
 * The advisory severity the SCA tab shows for a detection, without a
 * detection row: the CVSS 4 base is lowered or raised by the project's
 * security context when one is given, and the band of the resulting score is
 * the level.
 *
 * A malware advisory is critical by rule (a malicious package always blocks),
 * not by its vector. This is the one case where the level can differ from what
 * the SCA tab recomputes from the stored scores: ingestion stores
 * `effectiveSeverity: 'critical'` for it, but a weak-vector malware advisory
 * reads lower when recomputed from its scores.
 */
export function scaAdvisorySeverity(
  affected: VulnerabilityOsvAffected,
  scoring: ScoringContext | null,
  cvss: CvssCalculatorService,
): EffectiveSeverity {
  // Malware carries no CVSS of its own and is always shown as critical.
  if (isMalwareAdvisory(affected.vulnerability)) {
    return MALWARE_EFFECTIVE_SEVERITY;
  }
  const { severity } = scaBaseSeverity(affected);
  const base = scaCvss4Base(affected, severity, cvss);

  let envScore: number | null = null;
  // As at ingestion: a vector that only stands for the label (no CVSS) is
  // left as it is, so the label stays the level shown.
  if (base?.vector && base.source !== 'severity' && scoring) {
    envScore =
      cvss.applyEnvironmentalMetrics(base.vector, scoring)
        ?.environmentalScore ?? null;
  }

  return (
    deriveEffectiveSeverity(envScore, base?.baseScore ?? null) ??
    (severity.toLowerCase() as EffectiveSeverity)
  );
}
