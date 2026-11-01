import React, { useEffect, useState } from 'react';

import { getFullMediaUrl, getThumbnailMediaUrl, loadAuthenticatedMedia } from '../../utils/privateMedia';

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
    const thumbnailUrl = getThumbnailMediaUrl(url);
    const displayUrl = thumbnailUrl || getFullMediaUrl(url);
    loadAuthenticatedMedia(displayUrl).catch(() => thumbnailUrl ? loadAuthenticatedMedia(getFullMediaUrl(url)) : Promise.reject(new Error('media load failed'))).then(result => {
      revoke = result.revoke;
      if (!cancelled) setSrc(result.src);
      else revoke?.();
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; revoke?.(); };
  }, [url]);

  if (failed) return <div role="img" aria-label={alt} className={`flex items-center justify-center bg-slate-100 text-slate-500 text-xs ${className}`}>Photo unavailable</div>;
  if (!src) return <div role="img" aria-label={`Loading ${alt}`} className={`animate-pulse bg-slate-200 ${className}`} />;
  return <img src={src} alt={alt} loading="lazy" decoding="async" onClick={() => onClick?.(getFullMediaUrl(url))} className={className} />;
};
