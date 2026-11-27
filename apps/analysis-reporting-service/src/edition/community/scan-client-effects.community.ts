import type { ScanClientEffects } from '../ports/scan-client-effects.port';

/**
 * The Community Edition notifies and files the issues of every scan,
 * whoever started it.
 */
export const KEEP_SCAN_CLIENT_EFFECTS: ScanClientEffects = {
  suppressClientEffects: () => false,
};
