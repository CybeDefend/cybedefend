jest.mock('@octokit/auth-app', () => ({ createAppAuth: jest.fn() }));
jest.mock('@octokit/rest', () => {
  const Octokit = jest.fn();
  (Octokit as unknown as { plugin: jest.Mock }).plugin = jest
    .fn()
    .mockReturnValue(Octokit);
  return { Octokit };
});
jest.mock('@octokit/plugin-retry', () => ({ retry: jest.fn() }));
jest.mock('@octokit/plugin-throttling', () => ({ throttling: jest.fn() }));
jest.mock('axios');

import { GithubController } from './github.controller';
import { GitlabController } from '../gitlab/gitlab.controller';

/**
 * The scan identity a caller may set (scan id, initializer, source) is a
 * server-side option of the service methods, never something a gRPC request
 * carries through. Every handler is called with a request that smuggles those
 * fields, and no argument it hands the service beyond the request itself may
 * carry them.
 */

/** The fields only a trusted in-process caller may set. */
const IDENTITY_FIELDS = ['initializerUserId', 'scanId', 'sourceType'];

/** A request carrying the identity fields next to the usual ones. */
const smugglingRequest = () => ({
  organizationId: 'org-1',
  projectId: 'p1',
  repositoryId: 'repo-1',
  projectIds: ['p1'],
  branch: 'main',
  initializerUserId: 'smuggled:x',
  scanId: 'scan-smuggled',
  sourceType: 'smuggled',
});

/** The handler names of a controller: every method but the constructor. */
const handlerNames = (prototype: object): string[] =>
  Object.getOwnPropertyNames(prototype).filter(
    (name) =>
      name !== 'constructor' &&
      typeof (prototype as Record<string, unknown>)[name] === 'function',
  );

/** A service double whose every method resolves an empty answer. */
const serviceDouble = () => {
  const calls = new Map<string, jest.Mock>();
  const proxy = new Proxy(
    {},
    {
      get: (_target, name: string) => {
        if (!calls.has(name)) calls.set(name, jest.fn().mockResolvedValue({}));
        return calls.get(name);
      },
    },
  );
  return { proxy, calls };
};

/** Every identity field found in the arguments after the request. */
const smuggledFields = (calls: Map<string, jest.Mock>) =>
  [...calls.entries()].flatMap(([method, mock]) =>
    mock.mock.calls.flatMap((args: unknown[]) =>
      args
        .slice(1)
        .filter(
          (arg): arg is Record<string, unknown> =>
            typeof arg === 'object' && arg !== null,
        )
        .flatMap((arg) =>
          IDENTITY_FIELDS.filter((field) => field in arg).map(
            (field) => `${method}: ${field}`,
          ),
        ),
    ),
  );

const logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };

describe.each([
  ['GithubController', GithubController],
  ['GitlabController', GitlabController],
] as const)(
  '%s — no handler forwards a caller-set scan identity',
  (_name, Controller) => {
    const handlers = handlerNames(Controller.prototype);

    it('has handlers to check', () => {
      expect(handlers.length).toBeGreaterThan(5);
    });

    it.each(handlers)('%s', async (handler) => {
      const { proxy, calls } = serviceDouble();
      const controller = new Controller(proxy as never, logger as never);

      await (
        controller as unknown as Record<
          string,
          (request: unknown) => Promise<unknown>
        >
      )[handler](smugglingRequest());

      expect(calls.size).toBeGreaterThan(0);
      expect(smuggledFields(calls)).toEqual([]);
    });
  },
);

describe('the scan start handlers', () => {
  it('GithubController.startScanForLastCommit passes no options', async () => {
    const { proxy, calls } = serviceDouble();
    const controller = new GithubController(proxy as never, logger as never);

    await controller.startScanForLastCommit(smugglingRequest() as never);

    const start = calls.get('startScanForLastCommitAndProject');
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0].slice(1)).toEqual([]);
  });

  it('GitlabController.startScanForLastCommit passes no options', async () => {
    const { proxy, calls } = serviceDouble();
    const controller = new GitlabController(proxy as never, logger as never);

    await controller.startScanForLastCommit(smugglingRequest() as never);

    const start = calls.get('startScanForLastCommit');
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0].slice(1)).toEqual([]);
  });
});
