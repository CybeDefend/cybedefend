import type { Provider } from '@nestjs/common';
import { SCAN_CLIENT_EFFECTS } from '../ports/scan-client-effects.port';
import { KEEP_SCAN_CLIENT_EFFECTS } from './scan-client-effects.community';

export const SCAN_CLIENT_EFFECTS_COMMUNITY_BINDINGS: Provider[] = [
  { provide: SCAN_CLIENT_EFFECTS, useValue: KEEP_SCAN_CLIENT_EFFECTS },
];
