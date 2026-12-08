import type { Repository } from '@/server/interfaces/IntegrationProvider';
import type { CreateProjectSource } from './createProjectSteps';

/**
 * A git repository named `host/path` (lower-case host, no scheme, no user, no
 * `.git`), as a caller hands it to the creation wizard.
 */
export interface RepositoryReference {
  /** The source whose repository list can hold it; `manual` for a host no integration serves. */
  source: CreateProjectSource;
  path: string;
  /** The last segment of the path: the name a project created by hand starts with. */
  name: string;
}

/** The hosts the GitHub and GitLab integrations list repositories from. */
const sourceOfHost = (host: string): CreateProjectSource =>
  host === 'github.com' ? 'github' : host === 'gitlab.com' ? 'gitlab' : 'manual';

/**
 * The source, path and name of a repository named `host/path`; null when the
 * value has no host or no path. The value may come from a client: it is only
 * compared and shown, never put in a URL.
 */
export function parseRepositoryReference(reference: string | null | undefined): RepositoryReference | null {
  if (typeof reference !== 'string') return null;
  const value = reference.trim();
  const slash = value.indexOf('/');
  if (slash <= 0) return null;
  const segments = value
    .slice(slash + 1)
    .split('/')
    .filter((segment) => segment !== '');
  if (segments.length === 0) return null;
  return {
    source: sourceOfHost(value.slice(0, slash).toLowerCase()),
    path: segments.join('/'),
    name: segments[segments.length - 1],
  };
}

/**
 * The repositories of a provider's list whose own path is `path`, compared
 * without case: GitHub's full name, GitLab's path with namespace (its display
 * name carries spaces and may differ in case).
 */
export function repositoriesAt(repositories: readonly Repository[], source: 'github' | 'gitlab', path: string): Repository[] {
  const wanted = path.toLowerCase();
  return repositories.filter((repo) => {
    const own = source === 'github' ? repo.fullName : repo.pathWithNamespace;
    return typeof own === 'string' && own !== '' && own.toLowerCase() === wanted;
  });
}
