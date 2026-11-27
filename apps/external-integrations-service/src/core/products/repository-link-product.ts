/**
 * How a repository scan is started. `graphOnly`: the repository was linked
 * from a closed product, so the scan builds the code graph and mines the
 * project's rules only (no scanner pod, no AppSec counter; security-scanning reads the flag
 * from the scan row it stores).
 */
export interface RepositoryScanOptions {
  graphOnly?: boolean;
  /**
   * The scan id to record instead of a fresh one, so a caller that retries a
   * start replays the same id and security-scanning refuses the duplicate.
   * Set only by in-process callers: no gRPC handler forwards it.
   */
  scanId?: string;
  /**
   * Who started the scan, recorded on the scan row; the provider integration
   * (`github-integration`, `gitlab-integration`) when absent. Set only by
   * in-process callers: no gRPC handler forwards it.
   */
  initializerUserId?: string;
  /**
   * Where the scan came from, recorded on the scan row; the provider
   * (`github`, `gitlab`) when absent. Set only by in-process callers: no
   * gRPC handler forwards it.
   */
  sourceType?: string;
}

/**
 * What the scan of a repository link (or a re-analysis started from that
 * product) is. The cloud answers `appsec` or `graph_only` (the closed rule
 * lives in the closed edition, reached through
 * `ENTITLEMENTS_PORT`); the Community Edition answers `none` with
 * `community_edition`: a link starts no scan. An unknown product is refused
 * INVALID_ARGUMENT 'Unknown product' in both editions, before any read.
 */
export type LinkScanDecision =
  | { scan: 'appsec' }
  | { scan: 'graph_only' }
  | { scan: 'none'; reason: 'community_edition' };
