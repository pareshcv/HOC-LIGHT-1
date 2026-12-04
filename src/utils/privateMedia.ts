export function getStaffAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('hoc_member_token') ||
    localStorage.getItem('hoc_admin_token') ||
    localStorage.getItem('hoc_rep_token') ||
    sessionStorage.getItem('hoc_member_token') ||
    sessionStorage.getItem('hoc_admin_token') ||
    sessionStorage.getItem('hoc_rep_token') ||
    localStorage.getItem('hoc_customer_token') ||
    sessionStorage.getItem('hoc_customer_token') || '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function isPrivateMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string' || typeof window === 'undefined') return false;
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.origin !== window.location.origin) return false;
    if (parsed.pathname === '/api/operational-photo-thumbnail') return true;
    const filename = parsed.pathname.split('/').pop()?.toLowerCase() || '';
    return filename.includes('invoice') || filename.includes('stock_jv') ||
      filename.includes('jv_') || filename.includes('pi_') || filename.includes('bilty') ||
      filename.startsWith('order_') || filename.includes('internal');
  } catch {
    return false;
  }
}

export function getFullMediaUrl(url: string): string {
  if (!url || typeof window === 'undefined') return url;
  try {
    const parsed = new URL(url, window.location.origin);
    parsed.searchParams.delete('thumbnail');
    return parsed.origin === window.location.origin ? parsed.pathname + parsed.search + parsed.hash : parsed.toString();
  } catch { return url; }
}

export function getThumbnailMediaUrl(url: string): string | null {
  if (!url || typeof window === 'undefined') return null;
  try { return new URL(url, window.location.origin).searchParams.get('thumbnail'); } catch { return null; }
}

/** Load protected order media with the signed-in account token for browser image elements. */
export async function loadAuthenticatedMedia(url: string): Promise<{ src: string; revoke?: () => void }> {
  const fullUrl = getFullMediaUrl(url);
  if (!isPrivateMediaUrl(fullUrl)) return { src: fullUrl };
  const response = await fetch(fullUrl, { headers: getStaffAuthHeaders(), credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Could not load private media (HTTP ${response.status}).`);
  const objectUrl = URL.createObjectURL(await response.blob());
  return { src: objectUrl, revoke: () => URL.revokeObjectURL(objectUrl) };
}

/** Same-origin, authorized thumbnail lookup for persisted operational photos. */
export function getOperationalThumbnailUrl(url: string): string | undefined {
  if (!url || /^(?:data:|blob:)/i.test(url)) return undefined;
  return '/api/operational-photo-thumbnail?source=' + encodeURIComponent(getFullMediaUrl(url));
}
