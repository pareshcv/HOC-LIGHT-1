import React, { useEffect, useState } from 'react';

export function getStaffAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('hoc_member_token') ||
    localStorage.getItem('hoc_admin_token') ||
    localStorage.getItem('hoc_rep_token') ||
    sessionStorage.getItem('hoc_member_token') ||
    sessionStorage.getItem('hoc_admin_token') ||
    sessionStorage.getItem('hoc_rep_token') || '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function isPrivateMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  let path = url;
  try { path = new URL(url, window.location.origin).pathname; } catch { /* keep relative path */ }
  const filename = path.split('/').pop()?.toLowerCase() || '';
  return filename.includes('invoice') || filename.includes('stock_jv') ||
    filename.includes('jv_') || filename.includes('pi_') || filename.includes('bilty') ||
    filename.startsWith('order_') || filename.includes('internal');
}

/** Load protected order media with the signed-in staff token for browser image elements. */
export async function loadAuthenticatedMedia(url: string): Promise<{ src: string; revoke?: () => void }> {
  if (!isPrivateMediaUrl(url)) return { src: url };
  const response = await fetch(url, { headers: getStaffAuthHeaders(), credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Could not load private media (HTTP ${response.status}).`);
  const objectUrl = URL.createObjectURL(await response.blob());
  return { src: objectUrl, revoke: () => URL.revokeObjectURL(objectUrl) };
}

interface AuthenticatedMediaImageProps {
  url: string;
  alt: string;
  className?: string;
  onClick?: (displayUrl: string) => void;
}

export const AuthenticatedMediaImage: React.FC<AuthenticatedMediaImageProps> = ({ url, alt, className = '', onClick }) => {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let revoke: (() => void) | undefined;
    setSrc('');
    setFailed(false);
    loadAuthenticatedMedia(url).then(result => {
      revoke = result.revoke;
      if (!cancelled) setSrc(result.src);
      else revoke?.();
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; revoke?.(); };
  }, [url]);

  if (failed) return <div role="img" aria-label={alt} className={`flex items-center justify-center bg-slate-100 text-slate-500 text-xs ${className}`}>Photo unavailable</div>;
  if (!src) return <div role="img" aria-label={`Loading ${alt}`} className={`animate-pulse bg-slate-200 ${className}`} />;
  return <img src={src} alt={alt} onClick={() => onClick?.(src)} className={className} />;
};
