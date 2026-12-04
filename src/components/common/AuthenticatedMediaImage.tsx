import React, { useEffect, useRef, useState } from 'react';

import { getFullMediaUrl, getThumbnailMediaUrl, loadAuthenticatedMedia } from '../../utils/privateMedia';

interface AuthenticatedMediaImageProps {
  url: string;
  alt: string;
  className?: string;
  onClick?: (displayUrl: string) => void;
  deferUntilVisible?: boolean;
  thumbnailOnly?: boolean;
  thumbnailFallbackUrl?: string;
}

export const AuthenticatedMediaImage: React.FC<AuthenticatedMediaImageProps> = ({ url, alt, className = '', onClick, deferUntilVisible = false, thumbnailOnly = false, thumbnailFallbackUrl }) => {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);

  const placeholderRef = useRef<HTMLDivElement>(null);
  const [hasEnteredViewport, setHasEnteredViewport] = useState(false);
  const mayLoad = !deferUntilVisible || hasEnteredViewport;

  useEffect(() => {
    const element = placeholderRef.current;
    if (mayLoad || !element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setHasEnteredViewport(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        setHasEnteredViewport(true);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [mayLoad]);

  useEffect(() => {
    if (!mayLoad) return;
    let cancelled = false;
    let revoke: (() => void) | undefined;
    setSrc('');
    setFailed(false);
    const thumbnailUrl = getThumbnailMediaUrl(url);
    const displayUrl = thumbnailUrl || getFullMediaUrl(url);
    loadAuthenticatedMedia(displayUrl).catch(error => {
      if (cancelled) throw error;
      if (thumbnailFallbackUrl) return loadAuthenticatedMedia(thumbnailFallbackUrl);
      if (thumbnailUrl && !thumbnailOnly) return loadAuthenticatedMedia(getFullMediaUrl(url));
      throw error;
    }).then(result => {
      revoke = result.revoke;
      if (!cancelled) setSrc(result.src);
      else revoke?.();
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; revoke?.(); };
  }, [url, mayLoad, thumbnailOnly, thumbnailFallbackUrl]);

  if (failed) return <div role="img" aria-label={alt} className={`flex items-center justify-center bg-slate-100 text-slate-500 text-xs ${className}`}>Photo unavailable</div>;
  if (!src) return <div ref={placeholderRef} role="img" aria-label={`Loading ${alt}`} className={`animate-pulse bg-slate-200 ${className}`} />;
  return <img src={src} alt={alt} loading="lazy" decoding="async" onClick={() => onClick?.(getFullMediaUrl(url))} className={className} />;
};
