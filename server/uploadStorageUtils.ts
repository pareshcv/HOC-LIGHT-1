import path from 'path';

/**
 * Hostinger Node.js apps run from a versioned directory like:
 * /home/<user>/domains/<domain>/hbuilds/versions/<build-id>/nodejs
 * Store uploads beside hbuilds so a new app version does not replace them.
 */
export function resolveHostingerPersistentUploadsDir(cwd: string): string | null {
  const resolved = path.resolve(cwd);
  const parts = resolved.split(path.sep).filter(Boolean);
  const hbuildsIndex = parts.findIndex((part, index) =>
    part === 'hbuilds' &&
    parts[index - 2] === 'domains' &&
    parts[index + 1] === 'versions' &&
    Boolean(parts[index + 2]) &&
    parts[index + 3] === 'nodejs' &&
    index + 4 === parts.length
  );

  if (hbuildsIndex < 2 || parts[hbuildsIndex - 2] !== 'domains') return null;
  return path.join(path.sep, ...parts.slice(0, hbuildsIndex), 'hoc_persistent_uploads');
}

export function resolveHostingerPersistentDataDir(cwd: string): string | null {
  const resolved = path.resolve(cwd);
  const parts = resolved.split(path.sep).filter(Boolean);
  const hbuildsIndex = parts.findIndex((part, index) =>
    part === 'hbuilds' &&
    parts[index - 2] === 'domains' &&
    parts[index + 1] === 'versions' &&
    Boolean(parts[index + 2]) &&
    parts[index + 3] === 'nodejs' &&
    index + 4 === parts.length
  );

  if (hbuildsIndex < 2 || parts[hbuildsIndex - 2] !== 'domains') return null;
  return path.join(path.sep, ...parts.slice(0, hbuildsIndex), 'hoc_persistent_data');
}

export function resolveHostingerDeploymentId(cwd: string): string | null {
  const resolved = path.resolve(cwd);
  const parts = resolved.split(path.sep).filter(Boolean);
  const nodejsIndex = parts.length - 1;
  if (
    nodejsIndex < 4 ||
    parts[nodejsIndex] !== 'nodejs' ||
    parts[nodejsIndex - 1] === undefined ||
    parts[nodejsIndex - 2] !== 'versions' ||
    parts[nodejsIndex - 3] !== 'hbuilds' ||
    parts[nodejsIndex - 5] !== 'domains'
  ) {
    return null;
  }

  const domainsIndex = parts.lastIndexOf('domains');
  if (domainsIndex < 0 || domainsIndex + 1 !== nodejsIndex - 4) return null;
  return parts[nodejsIndex - 1];
}

export function isPreviousDeploymentMarker(marker: unknown, currentDeploymentId: string): boolean {
  if (!marker || typeof marker !== 'object') return false;
  const deploymentId = (marker as { deploymentId?: unknown }).deploymentId;
  return typeof deploymentId === 'string' && deploymentId.length > 0 && deploymentId !== currentDeploymentId;
}
