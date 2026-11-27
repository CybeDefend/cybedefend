import type { Provider } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import type { ScanResponse } from '@grpc/security-scanning/scan';
import { ScanCompleteNotificationService } from './scan-complete-notification.service';
import { ScanQueueService } from './scan-queue.service';
import { QUEUE_NAMES } from './queue-names';
import { IssueIntegrationService } from '../vulnerability/issue-integration.service';
import { CyberiskRecomputeEnqueuer } from '../cyber-risk/cyberisk-recompute.enqueuer';
import { SastVulnerabilityDetections } from 'src/entities/sast-vulnerability-detections.entity';
import { IacVulnerabilityDetections } from 'src/entities/iac-vulnerability-detections.entity';
import { ScaVulnerabilityDetections } from 'src/entities/sca-vulnerability-detections.entity';
import { VulnerabilityDetectionsContainer } from 'src/entities/container_vulnerability_detections.entity';
import { SCAN_CLIENT_EFFECTS_COMMUNITY_BINDINGS } from 'src/edition/community/scan-client-effects.binding';
import { FakeRedis } from 'src/test-utils/fake-redis';

/**
 * The scan client-effects port in the Community Edition: whoever started a
 * scan, its end notifies the project and creates its issues. An initializer
 * that carries a prefix, whatever the prefix, is an ordinary user id here.
 */
describe('ScanCompleteNotificationService with the Community scan client-effects binding', () => {
  const INITIALIZER = 'any-prefix:user@example.org';

  let service: ScanCompleteNotificationService;
  let redis: FakeRedis;
  let dispatch: jest.SpyInstance;
  let issues: jest.SpyInstance;
  let cyberiskEnqueuer: { enqueue: jest.Mock };

  async function build(bindings: Provider[]) {
    redis = new FakeRedis();
    cyberiskEnqueuer = { enqueue: jest.fn().mockResolvedValue(undefined) };
    const grpc = { getService: jest.fn(() => ({ getScan: jest.fn() })) };
    const repo = { count: jest.fn().mockResolvedValue(0) };
    const module = await Test.createTestingModule({
      providers: [
        ScanCompleteNotificationService,
        ...bindings,
        { provide: 'GLOBAL_MANAGEMENT_SERVICE', useValue: grpc },
        { provide: 'EXTERNAL_INTEGRATIONS_SERVICE', useValue: grpc },
        { provide: 'SECURITY_SCANNING_SERVICE', useValue: grpc },
        {
          provide: getRepositoryToken(SastVulnerabilityDetections),
          useValue: repo,
        },
        {
          provide: getRepositoryToken(IacVulnerabilityDetections),
          useValue: repo,
        },
        {
          provide: getRepositoryToken(ScaVulnerabilityDetections),
          useValue: repo,
        },
        {
          provide: getRepositoryToken(VulnerabilityDetectionsContainer),
          useValue: repo,
        },
        {
          provide: ScanQueueService,
          useValue: { getRedisClient: jest.fn().mockResolvedValue(redis) },
        },
        { provide: IssueIntegrationService, useValue: {} },
        {
          provide: getQueueToken(QUEUE_NAMES.SCAN_END_EVALUATION),
          useValue: { add: jest.fn() },
        },
        { provide: CyberiskRecomputeEnqueuer, useValue: cyberiskEnqueuer },
      ],
    }).compile();
    service = module.get(ScanCompleteNotificationService);
    service.onModuleInit();
    dispatch = jest
      .spyOn(service as never, 'dispatchNotifications')
      .mockResolvedValue(undefined as never);
    issues = jest
      .spyOn(service as never, 'triggerIssueCreation')
      .mockResolvedValue(undefined as never);
  }

  const scan = (): ScanResponse =>
    ({
      containers: [{ image: 'scanlink-sca', status: 'completed' }],
      isDiffScan: false,
      initializerUserId: INITIALIZER,
      branch: 'main',
    }) as unknown as ScanResponse;

  beforeEach(() => build(SCAN_CLIENT_EFFECTS_COMMUNITY_BINDINGS));

  it('dispatchScanEnd notifies, creates the issues and recomputes the cyber-risk', async () => {
    const outcome = await (
      service as unknown as {
        dispatchScanEnd: (
          scanId: string,
          projectId: string,
          scannerType: string,
          scan: ScanResponse,
        ) => Promise<string>;
      }
    ).dispatchScanEnd('scan-ce-1', 'proj-1', 'sca', scan());

    expect(outcome).toBe('dispatched');
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(issues).toHaveBeenCalledTimes(1);
    expect(cyberiskEnqueuer.enqueue).toHaveBeenCalledWith(
      'proj-1',
      'scan_complete',
    );
  });

  it('the deferred notifyScanComplete notifies and creates the issues too', async () => {
    redis.store.set(
      'scan-notification-deferred:scan-ce-2',
      JSON.stringify({ projectId: 'proj-1', scannerType: 'sast' }),
    );
    jest
      .spyOn(service as never, 'fetchScanForFinalization')
      .mockResolvedValue(scan() as never);

    await service.notifyScanComplete('scan-ce-2');

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(issues).toHaveBeenCalledTimes(1);
    expect(cyberiskEnqueuer.enqueue).toHaveBeenCalledWith(
      'proj-1',
      'scan_complete',
    );
    expect(redis.store.has('scan-notification-deferred:scan-ce-2')).toBe(false);
  });

  it('a module that binds no edition layer notifies as well', async () => {
    await build([]);
    redis.store.set(
      'scan-notification-deferred:scan-ce-3',
      JSON.stringify({ projectId: 'proj-1', scannerType: 'sast' }),
    );
    jest
      .spyOn(service as never, 'fetchScanForFinalization')
      .mockResolvedValue(scan() as never);

    await service.notifyScanComplete('scan-ce-3');

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(issues).toHaveBeenCalledTimes(1);
  });
});
