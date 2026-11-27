/**
 * Edition port: whether a completed scan's client-facing effects are withheld.
 * Those effects are the scan-complete notifications (mail, Slack), the issue
 * tracker tickets and the scan-completed listeners. The scan's results stay
 * real either way, so the cyber-risk recompute always runs. The Community
 * Edition binds a policy that never withholds them
 * (src/edition/community/scan-client-effects.binding.ts).
 *
 * Distinct from SCAN_COMPLETED_LISTENERS: a listener reacts to a completed
 * scan and cannot stop anything; this port decides before the effects run.
 */
export const SCAN_CLIENT_EFFECTS = 'SCAN_CLIENT_EFFECTS';

export interface ScanClientEffects {
  suppressClientEffects(scan: { initializerUserId?: string | null }): boolean;
}
