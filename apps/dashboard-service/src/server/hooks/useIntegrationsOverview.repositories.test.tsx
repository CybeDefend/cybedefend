import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const getIntegrationsOverview = vi.hoisted(() => vi.fn());
const getGitlabRepositories = vi.hoisted(() => vi.fn());
vi.mock('@/server/services/integrations/integrationsOverviewService', () => ({
  getIntegrationsOverview,
}));
vi.mock('@/server/services/integrations/gitlabIntegrationsService', () => ({
  getGitlabRepositories,
}));

import { invalidateIntegrationsCache, useCombinedIntegrations } from './useIntegrationsOverview';

const gitlabInstallation = {
  id: 'g-1',
  userId: 'user-1',
  organizationId: 'org',
  gitlabUserId: 1,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

describe('useCombinedIntegrations — the GitLab repositories', () => {
  beforeEach(() => {
    getIntegrationsOverview.mockReset();
    getGitlabRepositories.mockReset();
    invalidateIntegrationsCache();
  });

  // The display name (« Acme / Platform / Infra ») is not the path a git origin carries.
  it('keeps the path with namespace next to the display name', async () => {
    getIntegrationsOverview.mockResolvedValue({ github: null, gitlab: gitlabInstallation, slack: null, jira: null, containerRegistry: { total: 0, byType: [] } });
    getGitlabRepositories.mockResolvedValue({
      organizationId: 'org',
      repositories: [
        { id: 'r-1', name: 'Infra', nameWithNamespace: 'Acme / Platform / Infra', pathWithNamespace: 'acme/platform/infra', projectId: null },
      ],
    });

    const { result } = renderHook(() => useCombinedIntegrations('org-gitlab-paths', { fetchGithubRepos: false }));

    await waitFor(() => expect(result.current.gitlabRepositories).toHaveLength(1));
    expect(result.current.gitlabRepositories[0]).toMatchObject({
      id: 'r-1',
      fullName: 'Acme / Platform / Infra',
      nameWithNamespace: 'Acme / Platform / Infra',
      pathWithNamespace: 'acme/platform/infra',
    });
  });
});
