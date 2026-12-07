import { describe, it, expect, vi, beforeEach } from 'vitest';

const get = vi.fn();
const patch = vi.fn();
vi.mock('../api/gatewayAPI', () => ({
  default: {
    get: (...a: any[]) => get(...a),
    patch: (...a: any[]) => patch(...a),
  },
}));

import { fetchProject, updateProject, invalidateProjectCache } from './projectService';

const base = { name: 'x', teamId: 't', teamName: 'team', createdAt: '', updatedAt: '' };

describe('dependency check thresholds mapping', () => {
  beforeEach(() => {
    get.mockReset();
    patch.mockReset();
    invalidateProjectCache();
  });

  it('fetchProject defaults the dependency check thresholds of an older gateway to high, 30, 48', async () => {
    get.mockResolvedValue({ data: { projectId: 'p-1', ...base } });
    const p = await fetchProject('p-1');
    expect(p.dependencyCheckBlockSeverity).toBe('high');
    expect(p.dependencyCheckNewPackageDays).toBe(30);
    expect(p.dependencyCheckRecentVersionHours).toBe(48);
  });

  it('fetchProject keeps explicit values, 0 included', async () => {
    get.mockResolvedValue({
      data: {
        projectId: 'p-2', ...base,
        dependencyCheckBlockSeverity: 'low',
        dependencyCheckNewPackageDays: 0,
        dependencyCheckRecentVersionHours: 720,
      },
    });
    const p = await fetchProject('p-2');
    expect(p.dependencyCheckBlockSeverity).toBe('low');
    expect(p.dependencyCheckNewPackageDays).toBe(0);
    expect(p.dependencyCheckRecentVersionHours).toBe(720);
  });

  it('updateProject sends the thresholds and maps the answer with the same defaults', async () => {
    patch.mockResolvedValue({
      data: { success: true, message: 'ok', projectInformations: { projectId: 'p-3', ...base } },
    });
    const p = await updateProject('p-3', { dependencyCheckNewPackageDays: 0 });
    expect(patch.mock.calls[0][1]).toMatchObject({ dependencyCheckNewPackageDays: 0 });
    expect(p.dependencyCheckNewPackageDays).toBe(30);
  });
});
