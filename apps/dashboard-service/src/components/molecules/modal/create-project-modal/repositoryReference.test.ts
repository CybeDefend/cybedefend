import { describe, expect, it } from 'vitest';
import type { Repository } from '@/server/interfaces/IntegrationProvider';
import { parseRepositoryReference, repositoriesAt } from './repositoryReference';

describe('parseRepositoryReference — a repository named host/path', () => {
  it('reads a github.com repository as a GitHub one', () => {
    expect(parseRepositoryReference('github.com/acme/web')).toEqual({ source: 'github', path: 'acme/web', name: 'web' });
  });

  it('reads a gitlab.com repository as a GitLab one, nested groups included', () => {
    expect(parseRepositoryReference('gitlab.com/acme/platform/infra')).toEqual({ source: 'gitlab', path: 'acme/platform/infra', name: 'infra' });
  });

  it('reads any other host as a project created by hand, named after the last segment', () => {
    expect(parseRepositoryReference('gitlab.example.com/acme/web')).toEqual({ source: 'manual', path: 'acme/web', name: 'web' });
    expect(parseRepositoryReference('bitbucket.org/acme/api')).toEqual({ source: 'manual', path: 'acme/api', name: 'api' });
    expect(parseRepositoryReference('github.com:8443/acme/web')).toEqual({ source: 'manual', path: 'acme/web', name: 'web' });
  });

  it('compares the host without case', () => {
    expect(parseRepositoryReference('GitHub.com/Acme/Web')).toEqual({ source: 'github', path: 'Acme/Web', name: 'Web' });
  });

  it('never takes a host that only looks like a known one', () => {
    expect(parseRepositoryReference('github.com.evil.io/acme/web')?.source).toBe('manual');
    expect(parseRepositoryReference('__proto__/acme/web')?.source).toBe('manual');
    expect(parseRepositoryReference('constructor/acme/web')?.source).toBe('manual');
  });

  it('reads nothing without a host and a path', () => {
    for (const value of ['', 'github.com', 'github.com/', '/acme/web', undefined, null]) {
      expect(parseRepositoryReference(value)).toBeNull();
    }
  });
});

describe('repositoriesAt — the repositories of a list at a path', () => {
  const github = (id: string, fullName: string, projectId: string | null = null): Repository => ({
    id,
    name: fullName.split('/').pop() ?? '',
    fullName,
    nameWithNamespace: fullName,
    projectId,
  });
  const gitlab = (id: string, pathWithNamespace: string): Repository => ({
    id,
    name: pathWithNamespace.split('/').pop() ?? '',
    fullName: 'Acme / Platform / Infra',
    nameWithNamespace: 'Acme / Platform / Infra',
    pathWithNamespace,
    projectId: null,
  });

  it('finds a GitHub repository by its full name, without case', () => {
    const list = [github('r-1', 'acme/web'), github('r-2', 'acme/web-old')];
    expect(repositoriesAt(list, 'github', 'Acme/Web').map((r) => r.id)).toEqual(['r-1']);
  });

  it('finds a GitLab repository by its path with namespace, never by its display name', () => {
    const list = [gitlab('g-1', 'acme/platform/infra')];
    expect(repositoriesAt(list, 'gitlab', 'acme/platform/infra').map((r) => r.id)).toEqual(['g-1']);
    expect(repositoriesAt(list, 'gitlab', 'Acme / Platform / Infra')).toEqual([]);
  });

  it('matches no part of a path', () => {
    expect(repositoriesAt([github('r-1', 'acme/web')], 'github', 'acme/we')).toEqual([]);
    expect(repositoriesAt([github('r-1', 'acme/web')], 'github', 'web')).toEqual([]);
  });

  it('reads no GitLab repository that carries no path', () => {
    const noPath: Repository = { id: 'g-1', name: 'infra', fullName: 'acme/infra', nameWithNamespace: 'acme/infra', projectId: null };
    expect(repositoriesAt([noPath], 'gitlab', 'acme/infra')).toEqual([]);
  });
});
